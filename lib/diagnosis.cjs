'use strict';
const crypto = require('node:crypto');
const { assess } = require('./assessment.cjs');
const INBOX = 'harry@encoremarketingsystem.com';
const SEARCH_FIELDS = 'places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions';
const DETAIL_FIELDS = 'id,displayName,formattedAddress,nationalPhoneNumber,websiteUri,rating,userRatingCount,regularOpeningHours,photos,reviews,googleMapsUri,primaryTypeDisplayName,businessStatus,attributions';
class PublicError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
const text = (v, max = 240) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const validEmail = v => /^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(v) && v.length <= 254;
function safeUrl(value) { try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; } catch { return null; } }
function sign(payload, secret) { const data = Buffer.from(JSON.stringify(payload)).toString('base64url'); return data + '.' + crypto.createHmac('sha256', secret).update(data).digest('base64url'); }
function verify(token, secret, now) {
  if (typeof token !== 'string' || token.length > 12000) throw new PublicError(400, 'BAD_SELECTION', '매장을 다시 검색해 주세요.');
  const [data, signature, extra] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(data || '').digest('base64url');
  const a = Buffer.from(signature || ''), b = Buffer.from(expected);
  if (extra || a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new PublicError(400, 'BAD_SELECTION', '매장을 다시 검색해 주세요.');
  let payload; try { payload = JSON.parse(Buffer.from(data, 'base64url')); } catch { throw new PublicError(400, 'BAD_SELECTION', '매장을 다시 검색해 주세요.'); }
  if (!Number.isFinite(payload.exp) || now > payload.exp || !/^[A-Za-z0-9_-]{1,200}$/.test(payload.id || '')) throw new PublicError(400, 'EXPIRED_SELECTION', '검색 결과가 만료되었습니다. 다시 검색해 주세요.');
  return payload;
}
function attribution(list) { return (Array.isArray(list) ? list : []).slice(0, 10).map(a => ({ provider: text(a.provider, 200), uri: safeUrl(a.providerUri) })); }
function makeDiagnosis(place, now) {
  const hasWebsite = typeof place.websiteUri === 'string' && !!safeUrl(place.websiteUri);
  const hours = place.regularOpeningHours;
  const days = Array.isArray(hours?.weekdayDescriptions) ? hours.weekdayDescriptions.filter(x => typeof x === 'string').slice(0, 7) : [];
  const hasHours = days.length > 0 || (Array.isArray(hours?.periods) && hours.periods.length > 0);
  const d = {
    placeId: place.id, name: text(place.displayName?.text, 200) || '상호명 확인 불가', address: text(place.formattedAddress, 500) || null,
    phone: text(place.nationalPhoneNumber, 80) || null, websiteUri: safeUrl(place.websiteUri), hasWebsite, hasHours, hours: days,
    category: text(place.primaryTypeDisplayName?.text, 200) || null, businessStatus: text(place.businessStatus, 80) || null,
    rating: Number.isFinite(place.rating) && place.rating >= 0 && place.rating <= 5 ? place.rating : null,
    reviewCount: Number.isSafeInteger(place.userRatingCount) && place.userRatingCount >= 0 ? place.userRatingCount : null,
    returnedPhotoCount: Array.isArray(place.photos) ? Math.min(place.photos.length, 10) : null,
    reviewSamples: (Array.isArray(place.reviews) ? place.reviews : []).slice(0, 3).map(r => ({ author: text(r.authorAttribution?.displayName, 200) || 'Google 사용자', authorUri: safeUrl(r.authorAttribution?.uri), authorPhoto: safeUrl(r.authorAttribution?.photoUri), uri: safeUrl(r.googleMapsUri), rating: Number.isFinite(r.rating) ? r.rating : null, text: text(r.text?.text, 2000), publishTime: text(r.publishTime, 80), relativeTime: text(r.relativePublishTimeDescription, 160) })),
    attributions: attribution(place.attributions), mapsUri: safeUrl(place.googleMapsUri), fetchedAt: new Date(now).toISOString(), source: 'Google Maps / Places API (New)',
    limitations: ['사진 수는 API가 반환한 일부 사진 수이며 등록된 전체 사진 수가 아닙니다.', '리뷰는 관련성 기준으로 제공된 일부 표본이며 최신순·전체 리뷰를 뜻하지 않습니다.', '사장님 답글률·검색 순위·노출 수·전화 클릭 수는 이 공개정보 진단으로 확인할 수 없습니다.']
  };
  d.recommendations = [];
  if (!d.websiteUri) d.recommendations.push('공개 조회에서 웹사이트를 확인하지 못했습니다. 홈페이지 연결 상태를 검토해 보세요.');
  if (!d.hasHours) d.recommendations.push('공개 조회에서 영업시간을 확인하지 못했습니다. 매장 프로필의 시간 안내를 검토해 보세요.');
  if (!d.phone) d.recommendations.push('공개 조회에서 전화번호를 확인하지 못했습니다. 고객 문의 경로를 점검해 보세요.');
  if (d.businessStatus && d.businessStatus !== 'OPERATIONAL') d.recommendations.push('영업 상태가 운영 중으로 반환되지 않았습니다. 실제 영업 상태를 확인해 주세요.');
  if (!d.recommendations.length) d.recommendations.push('기본 연락·방문 안내가 공개 조회에서 확인됩니다. 최신 상품·행사 안내가 실제 매장 상황과 일치하는지 점검해 보세요.');
  d.assessment = assess(d);
  return d;
}
function mailText(lead, d) {
  if (lead.stage2) return ['[앵콜] 상담 후 무료 2차 정밀 진단 신청', '신청 매장: ' + lead.storeName, '지역: ' + lead.region, '이메일: ' + lead.email, '전화번호: ' + lead.phone, '동의: 앵콜(Encore)이 2차 진단서 발송, 구글 관리 권한 안내 및 서비스 제안을 위해 이메일·전화로 연락하는 데 동의함', '접수 유형: 상담 후 무료 2차 진단 / 담당자 수동 분석', '안내: 관리 권한 요청은 아직 자동 발송되지 않았습니다.', 'Place ID: ' + d.placeId, '', '담당자 처리 순서: 1) 이메일·전화로 상담하고 대상 매장을 확인 2) 앵콜의 Google 비즈니스 프로필 관리 센터에서 권한 요청 발송 3) 업주의 승인 후 접근 가능한 실적을 수동으로 분석 4) 무료 2차 진단서를 신청 이메일로 전달. 검색·지도 노출, 전화·길찾기·웹사이트 클릭, 제공되는 검색어와 리뷰 답글 현황을 실제 조회 기간과 함께 정리하세요. 제공되지 않은 항목은 미확인으로 표시합니다.'].join('\n');
  // Retain Encore recommendations, not raw Google reviews/photos/metrics.
  const analysis = d.assessment ? ['앵콜 자체 진단 의견:', d.assessment.headline, ...d.assessment.priorities.map((p, i) => (i + 1) + '. ' + p.title + '\n실행: ' + p.action + '\n서비스 제안: ' + p.service), '', '내부 실적과 실제 방문·매출은 별도 확인이 필요합니다.'] : [];
  return ['[Google Business Profile 에이전시 - 앵콜] 1차 무료 진단 신청', '', '신청 매장: ' + lead.storeName, '입력 지역: ' + lead.region, '신청 이메일: ' + lead.email, '신청·상담 활용 동의: 확인', '조회 시각: ' + d.fetchedAt, '', '담당자 확인용:', '고객 화면에서 공개정보 조회가 완료되었습니다.', '실제 조회 내용은 아래 Google 지도 원문에서 다시 확인해 주세요.', 'Place ID: ' + d.placeId, 'Google 지도: ' + (d.mapsUri || 'https://www.google.com/maps/search/?api=1&query=store&query_place_id=' + encodeURIComponent(d.placeId)), '', ...analysis, '후속 상담: 홈페이지 연결, 연락·방문 안내, 매장 소식과 QR·쿠폰 활용을 검토하세요.', 'Google 원문 리뷰·사진·실적 수치를 메일에 복제하지 않습니다.'].join('\n');
}
function smtpReady(env) { return !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && validEmail(env.SMTP_FROM || '')); }
async function sendSmtp(lead, d, env) {
  const nodemailer = require('nodemailer');
  const port = Number(env.SMTP_PORT || 465);
  if (![465, 587].includes(port)) throw new Error('SMTP_CONFIG');
  const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port, secure: port === 465, requireTLS: true, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 7000, disableFileAccess: true, disableUrlAccess: true });
  try {
    const result = await transport.sendMail({ from: env.SMTP_FROM, to: INBOX, replyTo: lead.email, subject: (lead.stage2 ? '[앵콜 2차 진단 신청] ' : '[앵콜 1차 진단] ') + lead.storeName.replace(/[\r\n]/g, ' '), text: mailText(lead, d) });
    if (!(result.accepted || []).some(x => String(x).toLowerCase() === INBOX)) throw new Error('SMTP_NOT_ACCEPTED');
  } finally { transport.close(); }
}
function createHandler({ env = process.env, fetcher = globalThis.fetch, now = Date.now, sendMail = sendSmtp } = {}) {
  // Warm-instance burst control, not a global Google billing quota. No persistent storage.
  const requestWindows = new Map();
  let instanceWindow = { reset: 0, count: 0 };
  function limitRequests(req) {
    if (env.VERCEL_ENV !== 'production') return;
    const time = now();
    if (time >= instanceWindow.reset) instanceWindow = { reset: time + 60000, count: 0 };
    for (const [key, entry] of requestWindows) if (time >= entry.reset) requestWindows.delete(key);
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim().slice(0, 120);
    const key = crypto.createHmac('sha256', env.DIAGNOSIS_SIGNING_SECRET).update(ip).digest('hex');
    const entry = requestWindows.get(key) || { reset: time + 60000, count: 0 };
    if (entry.count >= 12 || instanceWindow.count >= 60 || requestWindows.size >= 5000) throw new PublicError(429, 'REQUEST_LIMIT', '요청이 많습니다. 1분 후 다시 시도해 주세요.');
    entry.count++; instanceWindow.count++; requestWindows.set(key, entry);
  }
  function readiness() { return env.DIAGNOSIS_ENABLED === 'true' && !!env.GOOGLE_PLACES_API_KEY && (env.DIAGNOSIS_SIGNING_SECRET || '').length >= 32; }
  async function google(url, fields, body) {
    let r; try { r = await fetcher(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': fields }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10000) }); } catch { throw new PublicError(504, 'GOOGLE_TIMEOUT', '매장 조회 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.'); }
    if (!r.ok) throw new PublicError(r.status === 429 ? 429 : 502, r.status === 429 ? 'GOOGLE_QUOTA' : 'GOOGLE_UNAVAILABLE', r.status === 429 ? '조회 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.' : '매장 조회 서비스를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    try { return await r.json(); } catch { throw new PublicError(502, 'GOOGLE_BAD_RESPONSE', '매장 정보를 읽지 못했습니다. 다시 시도해 주세요.'); }
  }
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'GET') return res.status(200).json({ ready: readiness(), mailReady: smtpReady(env) });
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: '허용되지 않은 요청입니다.' }); }
    try {
      const expected = env.DIAGNOSIS_ALLOWED_ORIGIN || 'https://' + req.headers.host;
      if (!req.headers.origin || req.headers.origin !== expected) throw new PublicError(403, 'BAD_ORIGIN', '이 홈페이지에서 다시 신청해 주세요.');
      if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new PublicError(415, 'JSON_REQUIRED', '신청 내용을 다시 확인해 주세요.');
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      if (Buffer.byteLength(raw) > 8192) throw new PublicError(413, 'TOO_LARGE', '입력 내용이 너무 깁니다.');
      let body; try { body = JSON.parse(raw); } catch { throw new PublicError(400, 'BAD_JSON', '신청 내용을 다시 확인해 주세요.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new PublicError(400, 'BAD_INPUT', '입력 내용을 확인해 주세요.');
      if (body.website) throw new PublicError(400, 'BAD_INPUT', '입력 내용을 확인해 주세요.');
      if (!readiness()) throw new PublicError(503, 'NOT_CONFIGURED', '무료 진단 연결을 준비 중입니다. 아직 신청 정보는 전송되지 않았습니다.');
      const storeName = text(body.storeName, 160), region = text(body.region, 240), email = text(body.email, 254);
      if (!storeName || !region || /[\r\n]/.test(storeName + region) || !validEmail(email) || body.consent !== true) throw new PublicError(400, 'BAD_INPUT', '매장명·지역·이메일과 상담 활용 동의를 확인해 주세요.');
      if (!['search', 'diagnose', 'followup'].includes(body.action)) throw new PublicError(400, 'BAD_ACTION', '진단 단계를 다시 확인해 주세요.');
      limitRequests(req);
      if (body.action === 'followup') {
        const selected = verify(body.followupToken, env.DIAGNOSIS_SIGNING_SECRET, now());
        if (selected.kind !== 'followup' || selected.query !== storeName || selected.region !== region || selected.emailHash !== crypto.createHash('sha256').update(email).digest('hex')) throw new PublicError(400, 'BAD_SELECTION', '1차 진단을 다시 진행해 주세요.');
        const phone = text(body.phone, 40);
        if (!/^[+() .0-9-]{7,40}$/.test(phone) || phone.replace(/\D/g, '').length < 7 || body.followupConsent !== true) throw new PublicError(400, 'BAD_INPUT', '전화번호와 2차 진단 상담 동의를 확인해 주세요.');
        if (!smtpReady(env)) throw new PublicError(503, 'MAIL_UNAVAILABLE', '신청 메일 연결을 준비 중입니다.');
        try { await sendMail({ storeName, region, email, phone, stage2: true }, { placeId: selected.id }, env); }
        catch { throw new PublicError(502, 'MAIL_FAILED', '신청 메일을 전송하지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
        return res.status(200).json({ success: true, message: '무료 2차 진단 상담 신청이 메일 발송 서버에 접수됐습니다. 앵콜 담당자가 이메일·전화로 연락드립니다. 상담 후 관리 권한을 승인해 주시면 담당자가 분석한 무료 진단서를 이메일로 안내합니다.' });
      }
      if (body.action === 'search') {
        const data = await google('https://places.googleapis.com/v1/places:searchText', SEARCH_FIELDS, { textQuery: storeName + ' ' + region, languageCode: 'ko', pageSize: 5 });
        const candidates = (Array.isArray(data.places) ? data.places : []).filter(p => /^[A-Za-z0-9_-]{1,200}$/.test(p.id || '')).slice(0, 5).map(p => ({ name: text(p.displayName?.text, 200), address: text(p.formattedAddress, 500), mapsUri: safeUrl(p.googleMapsUri), attributions: attribution(p.attributions), selectionToken: sign({ id: p.id, query: storeName, region, emailHash: crypto.createHash('sha256').update(email).digest('hex'), exp: now() + 15 * 60000 }, env.DIAGNOSIS_SIGNING_SECRET) }));
        if (!candidates.length) throw new PublicError(404, 'NOT_FOUND', '해당 매장을 찾지 못했습니다. 매장명이나 주소를 구체적으로 입력해 주세요.');
        return res.status(200).json({ success: true, candidates });
      }
      const selection = verify(body.selectionToken, env.DIAGNOSIS_SIGNING_SECRET, now());
      if (selection.query !== storeName || selection.region !== region || selection.emailHash !== crypto.createHash('sha256').update(email).digest('hex')) throw new PublicError(400, 'BAD_SELECTION', '신청 정보가 변경되었습니다. 매장을 다시 검색해 주세요.');
      const place = await google('https://places.googleapis.com/v1/places/' + encodeURIComponent(selection.id) + '?languageCode=ko', DETAIL_FIELDS);
      if (place.id !== selection.id) throw new PublicError(502, 'WRONG_PLACE', '선택한 매장 정보를 확인하지 못했습니다. 다시 검색해 주세요.');
      const diagnosis = makeDiagnosis(place, now());
      const followupToken = sign({ kind: 'followup', id: selection.id, query: storeName, region, emailHash: selection.emailHash, exp: now() + 60 * 60000 }, env.DIAGNOSIS_SIGNING_SECRET);
      let mailStatus = 'not_configured';
      if (smtpReady(env)) { try { await sendMail({ storeName, region, email }, diagnosis, env); mailStatus = 'accepted'; } catch { mailStatus = 'failed'; } }
      return res.status(200).json({ success: true, diagnosis, followupToken, mail: { status: mailStatus, scope: '신청 정보·앵콜 개선 제안·원문 확인 링크', message: mailStatus === 'accepted' ? '앵콜 안내 메일이 발송 서버에 접수됐습니다.' : '진단 결과는 아래에 표시됩니다. 앵콜 안내 메일은 아직 전송되지 않았습니다.' } });
    } catch (e) {
      const known = e instanceof PublicError;
      // Never log submitted email, provider response bodies, headers, keys or review text.
      if (!known) console.error('diagnosis_handler_failed');
      return res.status(known ? e.status : 500).json({ success: false, code: known ? e.code : 'INTERNAL_ERROR', error: known ? e.message : '진단 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' });
    }
  };
}
module.exports = { createHandler, makeDiagnosis, mailText, safeUrl };
