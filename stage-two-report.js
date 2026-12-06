'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const fields = [
    ['views', '검색·지도 노출 수'], ['calls', '전화 걸기 클릭 수'], ['directions', '길찾기 요청 수'], ['web', '웹사이트 클릭 수'], ['coupons', '쿠폰 클릭 수'], ['queries', '실제 유입 검색어'], ['replies', '리뷰 답글 현황']
  ];
  const defaults = {
    views: '제공되는 검색어와 매장 소개·카테고리의 일치 여부를 확인하고, 상품·행사 안내의 관리 우선순위를 정하세요.',
    calls: '모바일에서 전화 버튼을 찾기 쉬운지, 매장 전화 수신·재고 문의 안내가 원활한지 점검하세요.',
    directions: '주소·입구·주차·영업시간 안내가 실제 매장과 맞는지 확인해 방문 준비를 돕습니다.',
    web: '연결된 모바일 페이지에서 전화·길찾기·행사·QR 쿠폰을 쉽게 찾을 수 있는지 점검하세요.',
    coupons: '별도 측정한 클릭과 실제 사용·재방문 기록을 구분하고 쿠폰 안내 동선을 점검하세요.',
    queries: '확인된 검색어를 고객 수요의 단서로 활용해 상품 소개와 매장 소식을 준비하세요. 순위 상승을 보장하지 않습니다.',
    replies: '집계 범위의 미응답 리뷰를 확인하고 사실에 맞는 답글을 준비하세요. 전체 고객 경험과 함께 검토합니다.'
  };
  function element(tag, value, cls) { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; }
  for (const [id, label] of fields) { const l = element('label', label); l.htmlFor = 'suggest-' + id; const t = element('textarea'); t.id = 'suggest-' + id; t.maxLength = 1200; t.placeholder = '실제 확인 내용에 따른 개선 제안'; $('suggestion-fields').append(l, t); }
  function count(id) { const raw = $(id).value.trim(); if (!raw) return null; const n = Number(raw); if (!Number.isSafeInteger(n) || n < 0) throw new Error('수치는 0 이상의 정수로 입력해 주세요.'); return n; }
  function numeric(n, unit) { return n === null ? '미확인' : n.toLocaleString('ko-KR') + unit; }
  $('report-form').addEventListener('input', () => { $('print').disabled = true; $('status').textContent = '입력 내용이 변경됐습니다. ‘진단서 만들기’를 눌러 다시 반영해 주세요.'; });
  $('report-form').addEventListener('submit', event => {
    event.preventDefault(); if (!$('report-form').reportValidity()) return;
    try {
      const store = $('store').value.trim(), source = $('source').value.trim(), conclusion = $('conclusion').value.trim();
      const start = $('start').value, end = $('end').value;
      if (!store || !source || !conclusion) throw new Error('매장명·데이터 출처·종합 진단을 입력해 주세요.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) throw new Error('실제 조회한 시작일과 종료일을 확인해 주세요.');
      const values = Object.fromEntries(['views','calls','directions','web','coupons','reviews','replies'].map(id => [id, count(id)]));
      if (values.replies !== null && values.reviews === null) throw new Error('답글률 계산을 위해 확인한 리뷰 수도 입력해 주세요.');
      if (values.replies !== null && values.replies > values.reviews) throw new Error('답글이 있는 리뷰 수는 확인한 리뷰 수보다 많을 수 없습니다.');
      if ((values.reviews !== null || values.replies !== null) && !$('review-period').value.trim()) throw new Error('리뷰를 점검한 범위와 기간을 입력해 주세요.');
      if (values.coupons !== null && !$('coupon-source').value.trim()) throw new Error('쿠폰 클릭의 별도 출처와 기간을 입력해 주세요.');
      const queries = $('queries').value.trim().split('\n').map(s => s.trim()).filter(Boolean);
      if (queries.length > 5) throw new Error('유입 검색어는 확인된 항목 최대 5줄로 입력해 주세요.');
      if (queries.length && !$('query-period').value.trim()) throw new Error('검색어의 실제 제공 기간을 입력해 주세요.');
      const reviewRate = values.reviews > 0 && values.replies !== null ? (values.replies / values.reviews * 100).toFixed(1) + '%' : '산출 불가';
      const actuals = {
        views: numeric(values.views, '회'), calls: numeric(values.calls, '건'), directions: numeric(values.directions, '건'), web: numeric(values.web, '건'),
        coupons: numeric(values.coupons, '건') + (values.coupons !== null ? '\n출처·기간: ' + $('coupon-source').value.trim() : ''),
        queries: queries.length ? queries.join('\n') + '\n집계: ' + $('query-period').value.trim() : '미확인',
        replies: values.reviews === null ? '미확인' : '점검 리뷰 ' + values.reviews.toLocaleString('ko-KR') + '개 · 답글 ' + numeric(values.replies, '개') + '\n답글률 ' + reviewRate + '\n범위: ' + $('review-period').value.trim()
      };
      $('report-rows').replaceChildren();
      for (const [id, title] of fields) {
        const known = id === 'queries' ? queries.length > 0 : id === 'replies' ? values.reviews !== null && values.replies !== null : values[id] !== null;
        const suggestion = $('suggest-' + id).value.trim() || (known ? defaults[id] : '해당 항목의 실제 데이터와 집계 범위를 먼저 확인하세요. 확인 전에는 성과를 판단하지 않습니다.');
        const row = element('tr'); const heading = element('th', title); heading.scope = 'row'; row.append(heading, element('td', actuals[id], 'actual'), element('td', suggestion, 'suggestion')); $('report-rows').append(row);
      }
      $('report-meta').replaceChildren(element('p', '대상 매장: ' + store + ($('region').value.trim() ? ' · ' + $('region').value.trim() : '')), element('p', '실적 기간: ' + start + ' ~ ' + end + ' (양 끝 날짜 포함)'), element('p', '확인 출처: ' + source), element('p', '작성일: ' + new Intl.DateTimeFormat('ko-KR', { timeZone: 'America/Los_Angeles' }).format(new Date())));
      $('report-summary').textContent = conclusion; $('report-plan').textContent = $('plan').value.trim(); $('plan-section').hidden = !$('plan').value.trim();
      $('empty').hidden = true; $('report-content').hidden = false; $('print').disabled = false; $('status').textContent = '진단서가 완성됐습니다. 수치와 제안을 검토한 뒤 인쇄 또는 PDF로 저장하세요. 서버로 전송하지 않았습니다.';
    } catch (e) { $('print').disabled = true; $('status').textContent = e.message; }
  });
  $('print').addEventListener('click', () => { if (!$('print').disabled) window.print(); });
})();
