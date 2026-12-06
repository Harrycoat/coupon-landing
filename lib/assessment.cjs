'use strict';
// Encore's evidence-based editorial rules. No external AI request or Google score.
function assess(d) {
  const checks = [], strengths = [], priorities = [];
  function item(title, confirmed, evidence, good, action, service) {
    checks.push({ title, status: confirmed ? '확인됨' : '확인 필요', evidence });
    if (confirmed) strengths.push({ title, detail: good, evidence });
    else priorities.push({ title, reason: evidence, action, service });
  }
  item('고객 문의 경로', !!d.phone, d.phone ? '공개 전화번호가 제공됩니다.' : '이번 공개 조회에서 전화번호를 확인하지 못했습니다.', '전화 문의를 받을 기본 경로가 마련되어 있습니다. 실제 연결 여부는 별도로 점검하세요.', '매장 전화번호와 실제 수신 상태를 확인하고 고객이 바로 전화할 수 있도록 안내하세요.', '모바일 홈페이지의 전화 문의 버튼');
  item('방문 시간 안내', d.hasHours, d.hasHours ? '공개 영업시간 정보가 제공됩니다.' : '이번 공개 조회에서 영업시간을 확인하지 못했습니다.', '방문 계획에 필요한 시간 정보가 있습니다. 공휴일과 임시 휴무도 실제 운영과 맞는지 확인하세요.', '요일별 영업시간과 휴무일을 확인해 프로필과 홈페이지에 안내하세요.', '영업시간·주소를 정리한 매장 홈페이지');
  item('홈페이지 연결', !!d.websiteUri, d.websiteUri ? '공개 프로필에 웹사이트 링크가 제공됩니다.' : '이번 공개 조회에서 웹사이트 링크를 확인하지 못했습니다.', '검색 고객을 추가 안내 페이지로 연결할 입구가 있습니다. 실제 페이지의 쿠폰·행사·전화 동선은 이번 조회로 평가하지 않았습니다.', '고객이 매장 소개·행사·문의 방법을 볼 수 있는 모바일 홈페이지를 연결하세요.', '매장 전용 홈페이지와 QR 쿠폰');
  checks.push({ title: '실제 고객 반응 & 답글 관리', status: '확인 필요 (2차 진단 대상)', evidence: (d.rating === null || d.reviewCount === null ? '평점 또는 리뷰 수는 이번 조회에서 확인되지 않았습니다. ' : '평균 별점 ' + d.rating + '점 · 리뷰 ' + d.reviewCount + '개는 확인됐습니다. ') + '실제 검색 노출·전화 클릭·길찾기와 사장님 답글 현황은 이번 공개정보 조회로 확인할 수 없습니다.' });
  if (d.reviewCount > 0 && d.rating >= 4) strengths.push({ title: '공개 리뷰 기반', evidence: '공개 평균 별점이 4점 이상이고 리뷰가 존재합니다.', detail: '이미 쌓인 리뷰를 고객 신뢰의 출발점으로 활용할 수 있습니다. 이는 방문·구매 성과나 경쟁점 우위를 증명하지는 않습니다.' });
  if (d.reviewCount === 0) priorities.push({ title: '리뷰 기반 만들기', reason: '공개 리뷰 수가 0개로 반환됐습니다.', action: '실제 방문 고객 모두에게 보상이나 긍정 평가 조건 없이 솔직한 리뷰를 요청하세요.', service: '매장 홈페이지와 연결한 리뷰 안내 QR' });
  else if (d.rating !== null && d.rating < 4 && d.reviewCount > 0) priorities.push({ title: '고객 경험 점검', reason: '공개 평균 별점이 4점 미만입니다. 4점은 앵콜의 점검 기준이며 업계 평균이 아닙니다.', action: '전체 리뷰에서 반복되는 불편을 직접 확인하고 해결할 항목부터 정리하세요. 일부 표본만으로 원인을 단정하지 않습니다.', service: '리뷰 응대와 고객 안내 동선 점검' });
  const low = (d.reviewSamples || []).filter(r => r.rating !== null && r.rating <= 2).length;
  if (low) priorities.push({ title: '낮은 평가 리뷰 후속 확인', reason: '제공된 리뷰 표본에 낮은 평가가 포함되어 있습니다. 최신순·전체 고객 의견은 아닙니다.', action: '해당 리뷰 원문과 실제 상황을 확인하고 사실에 맞는 답변·개선 안내를 준비하세요.', service: '사실 확인을 바탕으로 한 리뷰 답글 관리' });
  if (d.businessStatus && d.businessStatus !== 'OPERATIONAL') priorities.unshift({ title: '영업 상태 우선 확인', reason: '공개 영업 상태가 운영 중으로 반환되지 않았습니다.', action: '실제 영업 상태와 Google 프로필 표시가 일치하는지 먼저 확인하세요.', service: 'Google 비즈니스 프로필 기본정보 점검' });
  const essentials = [d.phone, d.hasHours, d.websiteUri].filter(Boolean).length;
  const headline = d.businessStatus && d.businessStatus !== 'OPERATIONAL' ? '영업 상태 확인이 우선입니다.' : essentials < 3 ? '고객이 문의·방문하기 전, 기본 안내부터 보완하세요.' : '기본 안내는 갖춰져 있습니다. 검색한 손님은 실제 방문으로 이어지고 있을까요?';
  priorities.push({ title: '홈페이지에서 방문 행동 연결', reason: d.websiteUri ? '링크는 확인됐지만 페이지 내용과 방문 전환 효과는 아직 확인하지 않았습니다.' : '검색 뒤 고객이 볼 전용 안내 페이지를 준비할 여지가 있습니다.', action: '모바일에서 전화·길찾기·행사·쿠폰을 쉽게 찾을 수 있는지 점검하세요. 쿠폰 도입은 현재 운영 확인 후 제안합니다.', service: '매장 전용 모바일 홈페이지·QR 쿠폰' });
  priorities.push({ title: '방문 후 재방문 동선 점검', reason: '공개 매장 정보만으로는 쿠폰 사용이나 고객 재방문 현황을 알 수 없습니다.', action: '매장 QR과 쿠폰으로 재방문 안내를 시작할 수 있는지 상담하세요. 현재 시스템이 없다고 단정하지 않습니다.', service: '앵콜 QR 마케팅과 매장 소식 안내' });
  priorities.push({ title: '실제 유입 실적 확인', reason: '공개 평점과 리뷰 수만으로 검색 노출이나 고객 행동 성과를 판단할 수 없습니다.', action: '2차 정밀 진단에서 접근 가능한 기간의 노출·전화 클릭·길찾기 등 내부 지표를 확인한 뒤 관리 우선순위를 정하세요.', service: '관리 권한 승인 후 담당자의 2차 정밀 진단' });
  // Percentage of the published Encore checklist points, never a conversion rate.
  const reviewPoints = d.reviewCount === null ? 0 : d.reviewCount >= 100 ? 15 : d.reviewCount >= 30 ? 10 : d.reviewCount > 0 ? 5 : 0;
  const readinessParts = [
    { label: '전화번호 확인', earned: d.phone ? 20 : 0, max: 20 },
    { label: '영업시간 확인', earned: d.hasHours ? 20 : 0, max: 20 },
    { label: '홈페이지 링크 확인', earned: d.websiteUri ? 20 : 0, max: 20 },
    { label: '공개 평균 평점', earned: d.rating === null ? 0 : d.rating / 5 * 25, max: 25 },
    { label: '공개 리뷰 기반', earned: reviewPoints, max: 15 }
  ];
  const readiness = { percent: Math.round(readinessParts.reduce((sum, p) => sum + p.earned, 0)), parts: readinessParts,
    rubric: '앵콜 자체 체크리스트의 확보 배점 비율입니다. 전화번호·영업시간·홈페이지 링크 각 20점, 평균 평점÷5×25점, 리뷰 100개 이상 15점·30~99개 10점·1~29개 5점·0개 0점으로 계산하고 최종 합계를 반올림합니다. 미확인 항목은 0점으로 산정하지만 실제 미등록이나 운영 문제로 확정하지 않습니다.',
    caveat: '고객 유입·전환·매출의 달성률 또는 Google 공식 평가가 아닙니다. 준비도가 높아도 실제 검색 노출·전화 클릭·길찾기는 별도 확인이 필요합니다.' };
  const signals = [
    { title: '기본 정보', tone: essentials === 3 ? 'green' : 'amber', status: essentials === 3 ? '안내 확인됨' : '추가 확인 필요', detail: '전화번호·영업시간·홈페이지 링크 기준' },
    { title: '방문 전환 동선', tone: 'amber', status: '점검 필요', detail: '링크만으로 전화·길찾기·쿠폰 동선의 효과는 판단할 수 없습니다.' },
    { title: '리뷰 응대·재방문', tone: 'neutral', status: '미확인', detail: '답글 관리 상태와 재방문 현황은 이번 공개 조회에 포함되지 않습니다.' }
  ];
  return { readiness, signals, headline, subtitle: essentials === 3 ? '공개된 기본 안내는 확인됐습니다. 실제 검색 노출 수·전화 클릭 수·길찾기 요청 수와 리뷰 답글 현황은 외부 데이터만으로 확인되지 않아 정밀 점검이 필요합니다.' : '이번 공개 조회에서 확인되지 않은 기본 안내를 먼저 점검하고, 실제 고객 반응은 2차 정밀 진단으로 확인하세요.', method: 'Google 공개정보를 바탕으로 작성한 앵콜 자체 분석입니다. Google 공식 점수·검색 순위 또는 매출 예측이 아닙니다.', checks, strengths, priorities: priorities.slice(0, 3), nextStep: '공개 정보만으로는 실제 고객이 어떤 검색어로 찾아왔는지, 전화와 길찾기를 몇 번 눌렀는지 확인할 수 없습니다. 연락처를 남겨주시면 앵콜 담당자가 상담을 통해 무료 2차 정밀 진단 서비스를 안내해 드립니다. 앵콜의 Google 비즈니스 프로필 관리 센터에서 보내는 관리 권한 요청을 승인해 주시면, 담당자가 조회 가능한 기간의 노출·클릭·검색어 및 리뷰 답글 현황을 분석해 진단서를 이메일로 보내드립니다. 제공 항목과 분석 기간은 실제 접근 가능한 데이터에 따라 달라집니다.' };
}
module.exports = { assess };
