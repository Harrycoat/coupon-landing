'use strict';
const crypto = require('node:crypto');
const FIELDS = 'places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions';
class InputError extends Error { constructor(status, message) { super(message); this.status = status; } }
const clean = (v, max) => typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/u.test(v) ? v.trim() : '';
function mapUrl(raw) {
  try { const u = new URL(raw); return u.protocol === 'https:' && /^(www\.)?google\.com$|^maps\.google\.com$|^maps\.app\.goo\.gl$/.test(u.hostname) ? u.href : null; } catch { return null; }
}
function webUrl(raw) { try { const u = new URL(raw); return u.protocol === 'https:' ? u.href : null; } catch { return null; } }
function parseInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new InputError(400, '검색 내용을 확인해 주세요.');
  const keyword = clean(body.keyword, 100);
  if (!keyword) throw new InputError(400, '업종이나 검색어를 100자 이내로 입력해 주세요.');
  const region = clean(body.region, 160);
  if (body.region !== undefined && body.region !== '' && !region) throw new InputError(400, '도시 또는 ZIP 코드를 160자 이내로 입력해 주세요.');
  const hasCoordinates = body.latitude !== undefined || body.longitude !== undefined;
  if (region && hasCoordinates) throw new InputError(400, '현재 위치와 입력 지역 중 하나를 선택해 주세요.');
  if (hasCoordinates) {
    if (typeof body.latitude !== 'number' || typeof body.longitude !== 'number' || !Number.isFinite(body.latitude) || !Number.isFinite(body.longitude) || Math.abs(body.latitude) > 90 || Math.abs(body.longitude) > 180) throw new InputError(400, '현재 위치를 확인하지 못했습니다. 도시 또는 ZIP 코드를 입력해 주세요.');
    return { keyword, latitude: body.latitude, longitude: body.longitude };
  }
  if (!region) throw new InputError(400, '내 위치 사용을 누르거나 도시·ZIP 코드를 입력해 주세요.');
  return { keyword, region };
}
function createHandler({ env = process.env, fetcher = globalThis.fetch, now = Date.now } = {}) {
  const windows = new Map();
  let instance = { until: 0, count: 0 };
  const ready = () => env.DIAGNOSIS_ENABLED === 'true' && !!env.GOOGLE_PLACES_API_KEY && (env.DIAGNOSIS_SIGNING_SECRET || '').length >= 32;
  function rateLimit(req) {
    const time = now();
    for (const [key, value] of windows) if (value.until <= time) windows.delete(key);
    if (instance.until <= time) instance = { until: time + 60000, count: 0 };
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim().slice(0,120);
    const key = crypto.createHmac('sha256', env.DIAGNOSIS_SIGNING_SECRET).update(ip).digest('hex');
    const entry = windows.get(key) || { until: time + 60000, count: 0 };
    if (entry.count >= 8 || instance.count >= 40 || (!windows.has(key) && windows.size >= 2000)) throw new InputError(429, '요청이 많습니다. 1분 후 다시 검색해 주세요.');
    entry.count++; instance.count++; windows.set(key, entry);
  }
  return async function handler(req, res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    if (req.method === 'GET') return res.status(200).json({ ready: ready() });
    if (req.method !== 'POST') { res.setHeader('Allow','GET, POST'); return res.status(405).json({ error:'허용되지 않은 요청입니다.' }); }
    try {
      // Same-origin previews work without changing the production diagnosis origin setting.
      const origin = req.headers.origin;
      if (!origin || (origin !== 'https://' + req.headers.host && origin !== env.DIAGNOSIS_ALLOWED_ORIGIN)) throw new InputError(403, '앵콜 홈페이지에서 다시 검색해 주세요.');
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new InputError(415, '검색 요청 형식을 확인해 주세요.');
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      if (Buffer.byteLength(raw) > 2048) throw new InputError(413, '검색 내용이 너무 깁니다.');
      let body; try { body = JSON.parse(raw); } catch { throw new InputError(400, '검색 내용을 확인해 주세요.'); }
      const input = parseInput(body);
      if (!ready()) throw new InputError(503, '동네 검색 연결을 준비 중입니다. 잠시 후 다시 이용해 주세요.');
      rateLimit(req);
      const query = { textQuery: input.region ? input.keyword + ' in ' + input.region : input.keyword, languageCode:'en', pageSize:5 };
      if (!input.region) query.locationBias = { circle:{ center:{ latitude:input.latitude, longitude:input.longitude }, radius:10000 } };
      let response;
      try {
        response = await fetcher('https://places.googleapis.com/v1/places:searchText', {
          method:'POST', headers:{ 'Content-Type':'application/json', 'X-Goog-Api-Key':env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask':FIELDS },
          body:JSON.stringify(query), signal:AbortSignal.timeout(10000)
        });
      } catch { throw new InputError(504,'검색 응답이 지연되고 있습니다. 다시 시도해 주세요.'); }
      if (!response.ok) throw new InputError(response.status === 429 ? 429 : 502, response.status === 429 ? '검색 한도에 도달했습니다. 잠시 후 다시 이용해 주세요.' : '매장 검색에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      let data; try { data = await response.json(); } catch { throw new InputError(502,'검색 결과를 읽지 못했습니다. 다시 시도해 주세요.'); }
      const places = (Array.isArray(data.places) ? data.places : []).slice(0,5).map(p=>({
        id: clean(p.id,200), name:clean(p.displayName?.text,240), address:clean(p.formattedAddress,600), mapsUri:mapUrl(p.googleMapsUri),
        attributions:(Array.isArray(p.attributions) ? p.attributions : []).slice(0,10).map(a=>({provider:clean(a.provider,200),uri:webUrl(a.providerUri)}))
      })).filter(p=>p.id && p.name && p.mapsUri);
      return res.status(200).json({ success:true, places, source:'Google Maps', limit:5 });
    } catch (e) {
      const known = e instanceof InputError;
      return res.status(known ? e.status : 500).json({ success:false, error:known ? e.message : '검색 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.' });
    }
  };
}
module.exports = { createHandler, parseInput, mapUrl };
