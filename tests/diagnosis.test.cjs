'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHandler, makeDiagnosis, mailText } = require('../lib/diagnosis.cjs');
const env = { DIAGNOSIS_ENABLED: 'true', GOOGLE_PLACES_API_KEY: 'TEST_ONLY_NOT_A_REAL_KEY', DIAGNOSIS_SIGNING_SECRET: 'test-only-32-character-signing-secret', SMTP_HOST: 'smtp.example.test', SMTP_USER: 'test', SMTP_PASS: 'TEST_ONLY_NOT_A_PASSWORD', SMTP_FROM: 'sender@example.test' };
const lead = { storeName: 'Amen', region: 'Bakersfield', email: 'owner@example.test', consent: true };
const candidate = { id: 'ChIJ_test_1', displayName: { text: 'Amen Beauty Supply' }, formattedAddress: 'Example address', googleMapsUri: 'https://maps.google.com/example' };
const detail = { ...candidate, rating: 4.6, userRatingCount: 38, nationalPhoneNumber: '(661) 555-0100', websiteUri: 'https://example.test', regularOpeningHours: { periods: [{ open: { day: 1 } }] }, photos: new Array(10).fill({}), reviews: [{ text: { text: '<img src=x onerror=alert(1)>' }, authorAttribution: { displayName: 'Author', uri: 'https://example.test/author' }, googleMapsUri: 'https://maps.google.com/review', rating: 5 }] };
function harness({ config = env, googleStatus = 200, googleBody, sendMail, clock } = {}) {
  const calls = [], mail = [];
  const handler = createHandler({ env: config, now: clock || (() => 1000000), fetcher: async (url, opts) => { calls.push({ url, ...opts }); return { ok: googleStatus === 200, status: googleStatus, json: async () => googleBody || (url.includes(':searchText') ? { places: [candidate, { ...candidate, id: 'ChIJ_test_2' }] } : detail) }; }, sendMail: sendMail || (async (...args) => mail.push(args)) });
  async function run(body = {}, overrides = {}) { const req = { method: 'POST', headers: { origin: 'https://preview.example.test', host: 'preview.example.test', 'content-type': 'application/json' }, body, ...overrides }; const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(data) { this.body = data; return this; } }; await handler(req, res); return res; }
  return { calls, mail, run };
}
test('disabled/missing-key readiness never calls Google or sends mail', async () => { const h = harness({ config: {} }); assert.deepEqual((await h.run({}, { method: 'GET' })).body, { ready: false, mailReady: false }); assert.equal((await h.run({ ...lead, action: 'search' })).code, 503); assert.equal(h.calls.length, 0); assert.equal(h.mail.length, 0); });
test('rejects cross-origin, unsupported method, wrong content type and invalid input before billing', async () => { const h = harness(); assert.equal((await h.run(lead, { method: 'DELETE' })).code, 405); assert.equal((await h.run(lead, { headers: { host: 'preview.example.test', origin: 'https://evil.test', 'content-type': 'application/json' } })).code, 403); assert.equal((await h.run(lead, { headers: { host: 'preview.example.test', origin: 'https://preview.example.test' } })).code, 415); for (const bad of [{ ...lead, email: 'bad' }, { ...lead, consent: false }, { ...lead, storeName: '' }, { ...lead, website: 'bot' }]) assert.equal((await h.run({ ...bad, action: 'search' })).code, 400); assert.equal(h.calls.length, 0); });
test('bounded search returns choices, minimal fields and no contact data to Google', async () => { const h = harness(); const r = await h.run({ ...lead, action: 'search' }); assert.equal(r.code, 200); assert.equal(r.body.candidates.length, 2); assert(r.body.candidates[1].selectionToken); const out = JSON.parse(h.calls[0].body); assert.equal(out.pageSize, 5); assert(!h.calls[0].body.includes(lead.email)); assert(!h.calls[0].headers['X-Goog-FieldMask'].includes('reviews')); assert.equal(h.mail.length, 0); });
test('Google quota/auth failures remain errors, not not-found or success', async () => { for (const [upstream, expected] of [[403, 502], [429, 429]]) { const h = harness({ googleStatus: upstream }); const r = await h.run({ ...lead, action: 'search' }); assert.equal(r.code, expected); assert.equal(r.body.success, false); assert(!JSON.stringify(r.body).includes(env.GOOGLE_PLACES_API_KEY)); } });
test('empty search is 404 and not an invented report', async () => { const h = harness({ googleBody: { places: [] } }); const r = await h.run({ ...lead, action: 'search' }); assert.equal(r.code, 404); assert.equal(h.mail.length, 0); });
test('signed selection detects tampering, changed applicant and expired search', async () => { let clock = 1000000; const h = harness({ clock: () => clock }); const token = (await h.run({ ...lead, action: 'search' })).body.candidates[0].selectionToken; assert.equal((await h.run({ ...lead, action: 'diagnose', selectionToken: token + 'bad' })).code, 400); assert.equal((await h.run({ ...lead, email: 'other@example.test', action: 'diagnose', selectionToken: token })).code, 400); clock += 16 * 60000; assert.equal((await h.run({ ...lead, action: 'diagnose', selectionToken: token })).code, 400); assert.equal(h.calls.length, 1); });
test('only confirmed choice is diagnosed; public facts and fixed-inbox email adapter are independent', async () => { const h = harness(); const token = (await h.run({ ...lead, action: 'search' })).body.candidates[0].selectionToken; const r = await h.run({ ...lead, action: 'diagnose', selectionToken: token }); assert.equal(r.code, 200); assert.equal(r.body.diagnosis.placeId, candidate.id); assert.equal(r.body.diagnosis.rating, 4.6); assert.equal(r.body.diagnosis.returnedPhotoCount, 10); assert.equal(r.body.diagnosis.photoCount, undefined); assert.equal(r.body.diagnosis.hasHours, true); assert.equal(r.body.mail.status, 'accepted'); assert.equal(h.mail.length, 1); assert(!JSON.stringify(r.body.diagnosis).includes(lead.email)); assert(h.calls[1].url.includes(candidate.id)); });
test('mail failure preserves successful on-screen result and never claims delivery', async () => { const h = harness({ sendMail: async () => { throw new Error('SMTP error with secret'); } }); const token = (await h.run({ ...lead, action: 'search' })).body.candidates[0].selectionToken; const r = await h.run({ ...lead, action: 'diagnose', selectionToken: token }); assert.equal(r.code, 200); assert.equal(r.body.mail.status, 'failed'); assert(r.body.diagnosis); assert(!JSON.stringify(r.body).includes('SMTP error')); });
test('missing values are unknown, empty hours are not configured, and unsafe URLs are rejected', () => { const d = makeDiagnosis({ id: 'test', regularOpeningHours: {}, websiteUri: 'javascript:alert(1)' }, 1000000); assert.equal(d.rating, null); assert.equal(d.reviewCount, null); assert.equal(d.returnedPhotoCount, null); assert.equal(d.hasHours, false); assert.equal(d.hasWebsite, false); assert.equal(d.websiteUri, null); assert(d.recommendations.length); assert.equal(d.score, undefined); });
test('mail contains applicant information and source reference, not Google review or metric snapshots', () => { const d = makeDiagnosis(detail, 1000000); const m = mailText(lead, d); assert(m.includes(lead.email)); assert(m.includes(candidate.id)); assert(!m.includes('onerror')); assert(!m.includes('4.6')); });
test('assessment distinguishes existing website, missing basics and low review samples without invented rankings', () => {
  const full = makeDiagnosis(detail, 1000000).assessment;
  assert(full.headline.includes('기본 안내는 갖춰져'));
  assert.equal(full.priorities.length, 3);
  assert(full.strengths.some(x => x.title === '홈페이지 연결'));
  assert(!full.priorities.some(x => x.title === '홈페이지 연결'));
  const missing = makeDiagnosis({ id: 'test' }, 1000000).assessment;
  assert(missing.headline.includes('기본 안내'));
  assert(missing.priorities.every(x => x.reason.includes('확인하지 못했')));
  const low = makeDiagnosis({ ...detail, reviews: [{ rating: 1 }] }, 1000000).assessment;
  assert(low.priorities.some(x => x.title === '낮은 평가 리뷰 후속 확인'));
  assert(low.method.includes('Google 공식 점수'));
});
test('followup requires report signature and contact consent; sends contact mail without additional Google calls', async () => {
  const h = harness();
  const selected = (await h.run({ ...lead, action: 'search' })).body.candidates[0].selectionToken;
  const report = (await h.run({ ...lead, action: 'diagnose', selectionToken: selected })).body;
  const body = { ...lead, action: 'followup', followupToken: report.followupToken, phone: '(661) 555-0100', followupConsent: true };
  assert.equal((await h.run({ ...body, followupConsent: false })).code, 400);
  assert.equal((await h.run({ ...body, phone: 'abc' })).code, 400);
  assert.equal((await h.run({ ...body, followupToken: selected })).code, 400);
  assert.equal((await h.run({ ...body, email: 'another@example.test' })).code, 400);
  assert.equal((await h.run(body)).code, 200);
  assert.equal(h.calls.length, 2);
  assert.equal(h.mail.length, 2);
  assert.equal(h.mail[1][0].stage2, true);
  assert.equal(h.mail[1][0].phone, body.phone);
  assert(mailText(h.mail[1][0], h.mail[1][1]).includes('업주의 승인 후')); assert(mailText(h.mail[1][0], h.mail[1][1]).includes('서비스 제안')); assert(mailText(h.mail[1][0], h.mail[1][1]).includes('아직 자동 발송되지 않았습니다')); 
  assert(mailText(lead, report.diagnosis).includes('앵콜 자체 진단 의견'));
});
test('followup SMTP failure is not reported as successful application', async () => {
  let fail = false;
  const h = harness({ sendMail: async () => { if (fail) throw new Error('private SMTP error'); } });
  const selected = (await h.run({ ...lead, action: 'search' })).body.candidates[0].selectionToken;
  const report = (await h.run({ ...lead, action: 'diagnose', selectionToken: selected })).body;
  fail = true;
  const r = await h.run({ ...lead, action: 'followup', followupToken: report.followupToken, phone: '6615550100', followupConsent: true });
  assert.equal(r.code, 502); assert.equal(r.body.success, false);
  assert(!JSON.stringify(r.body).includes('private SMTP'));
});

test('readiness percent uses disclosed weighted checklist, not an invented conversion estimate', () => {
  const complete = { ...detail, rating: 4.5, userRatingCount: 203 };
  const a = makeDiagnosis(complete, 1000000).assessment;
  assert.equal(a.readiness.percent, 98);
  assert.equal(a.readiness.parts.reduce((n, p) => n + p.max, 0), 100);
  assert.equal(makeDiagnosis({ ...complete, websiteUri: undefined }, 1000000).assessment.readiness.percent, 78);
  assert.equal(makeDiagnosis({ id: 'missing' }, 1000000).assessment.readiness.percent, 0);
  assert(a.readiness.rubric.includes('미확인'));
  assert(a.readiness.caveat.includes('전환'));
  assert(a.checks.some(c => c.title.includes('답글') && c.status === '확인 필요 (2차 진단 대상)'));
  assert.equal(a.signals[0].tone, 'green');
  assert.equal(a.signals[2].tone, 'neutral');
  for (const [count, expected] of [[0,0],[1,5],[29,5],[30,10],[99,10],[100,15]]) {
    const r = makeDiagnosis({ ...complete, userRatingCount: count }, 1000000).assessment.readiness;
    assert.equal(r.parts[4].earned, expected);
  }
});

test('production burst limit stops repeated paid searches before upstream and expires without persistent storage', async () => {
  let time = 1000000; const h = harness({ config: { ...env, VERCEL_ENV: 'production' }, clock: () => time });
  for (let i = 0; i < 12; i++) assert.equal((await h.run({ ...lead, action: 'search' })).code, 200);
  const limited = await h.run({ ...lead, action: 'search' }); assert.equal(limited.code, 429); assert.equal(h.calls.length, 12);
  time += 60001; assert.equal((await h.run({ ...lead, action: 'search' })).code, 200);
});
