'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const form = $('diagnosis-form'), submit = $('run-diagnosis'), status = $('diagnosis-status');
  let available = false, busy = false, generation = 0;
  function el(tag, value, cls) { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; }
  function url(raw) { try { const u = new URL(raw); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; } catch { return null; } }
  function link(raw, label) { const href = url(raw); if (!href) return el('span', label); const a = el('a', label); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  function notice(message) { status.textContent = message; }
  function pending(value) { busy = value; submit.disabled = value || !available; form.querySelectorAll('input').forEach(i => i.disabled = value); $('candidates').querySelectorAll('button').forEach(b => b.disabled = value); }
  function credits(target, rows) { target.replaceChildren(); for (const row of rows || []) target.append(link(row.uri, row.provider || '데이터 제공자')); }
  async function api(body) {
    const r = await fetch('/api/diagnosis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(30000) });
    let data; try { data = await r.json(); } catch { throw new Error('진단 서버 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
    if (!r.ok || !data.success) throw new Error(data.error || '매장 정보를 조회하지 못했습니다.');
    return data;
  }
  function render(data) {
    const d = data.diagnosis; $('report-title').textContent = d.name; $('report-time').textContent = '조회 시각: ' + new Date(d.fetchedAt).toLocaleString('ko-KR');
    const facts = [['주소', d.address], ['전화번호', d.phone], ['업종', d.category], ['평균 별점', d.rating === null ? null : '★ ' + d.rating], ['리뷰 수', d.reviewCount === null ? null : d.reviewCount.toLocaleString() + '개'], ['반환된 사진 수 (전체 아님)', d.returnedPhotoCount === null ? null : d.returnedPhotoCount + '장'], ['웹사이트', d.websiteUri], ['영업시간', d.hours.length ? d.hours.join(' / ') : (d.hasHours ? '시간 정보 제공됨' : null)]];
    $('facts').replaceChildren(); for (const [label, value] of facts) { const box = el('div', undefined, 'metric'); box.append(el('span', label)); if (label === '웹사이트' && value) box.append(link(value, value)); else box.append(el('strong', value === null ? '공개 조회에서 확인되지 않음' : value)); $('facts').append(box); }
    const maps = url(d.mapsUri); $('maps-source').hidden = !maps; if (maps) $('maps-source').href = maps;
    credits($('source-attributions'), d.attributions); $('review-samples').replaceChildren();
    for (const r of d.reviewSamples || []) {
      if (!url(r.uri)) continue; // Show review text only with a direct source link.
      const box = el('article', undefined, 'review'), head = el('div', undefined, 'review-head');
      if (url(r.authorPhoto)) { const img = document.createElement('img'); img.src = r.authorPhoto; img.alt = r.author; img.loading = 'lazy'; head.append(img); }
      head.append(link(r.authorUri, r.author)); box.append(head, el('p', (r.rating === null ? '' : '★ ' + r.rating + ' · ') + r.relativeTime, 'hint'), el('p', r.text), link(r.uri, 'Google Maps에서 리뷰 원문 보기 ↗')); $('review-samples').append(box);
    }
    if (!$('review-samples').childElementCount) $('review-samples').append(el('p', '표시할 수 있는 리뷰 표본이 없습니다. Google 지도 원문에서 확인해 주세요.', 'hint'));
    $('report-limitations').replaceChildren(); for (const line of d.limitations) $('report-limitations').append(el('li', line));
    $('recommendations').replaceChildren(); for (const line of d.recommendations) $('recommendations').append(el('li', line));
    $('mail-status').textContent = data.mail.message + ' 메일에는 신청 정보와 원문 확인 링크가 포함됩니다.';
    $('diagnosis-result').hidden = false; $('recommendation-panel').hidden = false; $('candidate-panel').hidden = true;
    notice('선택한 매장의 공개정보를 조회했습니다. 아래에서 결과를 확인해 주세요.');
  }
  async function diagnose(candidate, lead, version) {
    if (busy) return; pending(true); notice('선택한 매장의 공개정보를 확인하고 있습니다.');
    try { const data = await api({ ...lead, action: 'diagnose', selectionToken: candidate.selectionToken }); if (version === generation) render(data); }
    catch (e) { if (version === generation) notice(e.name === 'TimeoutError' ? '진단 응답이 지연되고 있습니다. 다시 시도해 주세요.' : e.message); }
    finally { pending(false); }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (busy || !available) return;
    for (const id of ['store', 'region', 'email']) $(id).value = $(id).value.trim();
    if (!form.reportValidity()) return;
    const lead = { storeName: $('store').value, region: $('region').value, email: $('email').value, consent: $('consent').checked, website: $('website').value };
    const version = ++generation; pending(true); $('diagnosis-result').hidden = true; $('recommendation-panel').hidden = true; $('candidate-panel').hidden = true; notice('매장을 검색하고 있습니다.');
    try {
      const data = await api({ ...lead, action: 'search' }); if (version !== generation) return;
      $('candidates').replaceChildren(); $('candidate-attributions').replaceChildren();
      for (const c of data.candidates) { const button = el('button', undefined, 'candidate'); button.type = 'button'; button.append(el('strong', c.name), el('span', c.address)); button.addEventListener('click', () => diagnose(c, lead, version)); $('candidates').append(button); for (const a of c.attributions || []) $('candidate-attributions').append(link(a.uri, a.provider)); }
      $('candidate-panel').hidden = false; notice('검색된 매장의 이름과 주소를 확인해 선택해 주세요. 아직 메일은 보내지 않았습니다.');
    } catch (e) { notice(e.name === 'TimeoutError' ? '검색 응답이 지연되고 있습니다. 다시 시도해 주세요.' : e.message); }
    finally { pending(false); }
  });
  form.addEventListener('input', () => { if (busy) return; ++generation; $('candidate-panel').hidden = true; });
  fetch('/api/diagnosis', { cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(async r => {
    if (!r.ok) throw new Error('unavailable'); const data = await r.json(); available = data.ready && data.mailReady; submit.disabled = !available; submit.textContent = available ? '우리 매장 검색하기 →' : '진단 연결 준비 중'; notice(available ? '매장을 검색하고 주소를 확인하면 화면에서 진단 결과를 볼 수 있습니다.' : '무료 진단 연결을 준비 중입니다. 아직 신청 정보는 전송되지 않습니다.');
  }).catch(() => { submit.disabled = true; submit.textContent = '진단 연결 준비 중'; notice('무료 진단 연결을 준비 중입니다. 아직 신청 정보는 전송되지 않습니다.'); });
})();
