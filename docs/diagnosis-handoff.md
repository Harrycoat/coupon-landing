# Encore 1차 무료 진단 - Places API 연결 인수인계

## 현재 확정 흐름
- 매장명·지역·이메일 입력 → 공개 매장 후보를 주소로 확인·선택 → 화면에서 실제 1차 결과 확인.
- 별도 신청 DB 없음. 이메일은 URL에 넣지 않으며 페이지 이동용 sessionStorage 값은 다음 페이지에서 삭제.
- 홈페이지의 2차 신청·자동 내부 실적 조회는 제외. 소유자가 수동 처리.
- 최신 사용자 지시: 1차는 Google Places API(New) 사용. GBP 관리자 권한·심사 대기와 별도.

## 새 구현
- api/diagnosis.js: 기존 백엔드와 독립된 Vercel Node 함수.
- lib/diagnosis.cjs: 후보 검색(최대5개, 최소필드), 서버서명 매장 선택(15분 만료), 상세 조회, 확인된 공개정보 반환, 고정 수신처 SMTP 발송.
- diagnosis-client.js + free-diagnosis.html: 준비 상태 확인, 신청 입력 검증, 매장 선택, 결과와 출처/리뷰 저작자 표시. innerHTML로 API·입력 텍스트를 넣지 않음.
- 조회 없는 값은 null/확인되지 않음. 사진은 반환된 일부 개수. 리뷰는 관련성 기준 일부 표본. 공식 노출점수·순위·답글률·내부실적을 만들지 않음.
- 메일 실패가 조회 결과를 숨기지 않음. accepted는 SMTP 서버 접수이며 수신함 도착 보장은 아님.
- 메일에는 신청자 제공 정보와 Google 지도 확인 링크를 포함. Google 데이터의 보관/재배포 제한 때문에 원문 리뷰·사진·수치 스냅샷은 이메일에 복제하지 않음. 사용자가 요청한 전체 보고서 이메일 보관은 허용 범위 확인 전 미구현.
- 테스트는 모의 응답/발송기만 사용. 실 Google 호출·SMTP 발송·과금 활성화·운영 병합은 하지 않음.

## 서버 환경 설정 (아직 없음, 값을 문서/저장소/채팅에 기록하지 않음)
- DIAGNOSIS_ENABLED=true: 명시적 활성화. 기본은 false.
- GOOGLE_PLACES_API_KEY: Places API(New)로 사용 제한한 서버 키. 브라우저·URL에 노출 금지.
- DIAGNOSIS_SIGNING_SECRET: 32자 이상 임의 비밀값, 매장 선택 검증용.
- SMTP_HOST / SMTP_PORT(465 또는587) / SMTP_USER / SMTP_PASS / SMTP_FROM(메일주소).
- DIAGNOSIS_ALLOWED_ORIGIN: 선택. 기본은 현재 배포의 https://Host. 로컬 HTTP 시험 시에만 로컬 origin 지정.
- 고정 수신처: harry@encoremarketingsystem.com. 요청에서 수신 주소를 받지 않음.

## 활성화 전 남은 작업
1. 사용자가 승인한 Google Cloud 프로젝트에서 Places API(New)·결제 상태·SKU별 할당량 확인. Text Search는 Pro 필드, 상세 요청에는 리뷰가 포함되어 상위 SKU 과금 가능. 별도 GBP 심사 불필요와 무료 무제한은 다른 개념.
2. 쿼터·요청 제한을 Google Cloud/Vercel 방화벽에서 설정. Origin·서명 검증은 비용 공격 방어용 전역 rate limit 대체가 아님. 관련 환경설정/비용 승인 전 ENABLED를 켜지 않음.
3. 기존 메일 계정의 서버 발송 설정. 메일 제공자의 앱 비밀번호/OAuth 정책에 맞춰 별도 확인. SMTP 계정 비밀번호 변경 없음.
4. 정적 사이트의 개인정보/이용약관과 Places 사용 조건 정합성 확인, 리뷰·사진 등 Google 데이터의 이메일 보관 요청은 범위 별도 확인.
5. 실제 검색1회·선택·조회·고객 화면 및 앵콜 메일 수신 검증. API 실패/SMTP 실패·모바일도 확인.
6. PR #6 미리보기 확인 후 운영 반영 승인.

## 보존 대상
encore-backend, 관리자 로그인, 기존 Google 관리 연동, 매장 DB, 예약, 쿠폰, vercel.json 변경 없음. 아멘/T-MART는 링크로만 연결.

## 공식 기술 근거
- https://developers.google.com/maps/documentation/places/web-service/text-search
- https://developers.google.com/maps/documentation/places/web-service/place-details
- https://developers.google.com/maps/documentation/places/web-service/policies
- https://developers.google.com/maps/documentation/places/web-service/usage-and-billing
- https://nodemailer.com/smtp


## Encore first-stage assessment update
- Added lib/assessment.cjs: deterministic evidence-based Encore interpretation, strengths, three priorities and matched service suggestions. No new AI provider or paid lookup. No fabricated Google score/rank/ROI.
- Result page leads with assessment and stage-two service-consultation form. Removed Olympic Golf sample link from results footer.
- Followup action accepts signed one-hour report token, original applicant email, phone and explicit contact consent. Sends to fixed Encore inbox, no DB and no extra Google call. Disabled after successful response in current page; cross-session replay/global rate limiting remains a launch concern.
- Stage-one notification now includes Encore action recommendations; Google raw review text/photo/metric snapshots remain excluded. This is not a full emailed copy of the on-screen Google dataset.
- Existing live lookup and SMTP delivery were confirmed by user screenshots before this update. New assessment/followup paths verified by 13 mocked server tests and mocked DOM interaction checks; live stage-two delivery still needs verification.
- Production remains unchanged. Preview envs include Places key, signing secret, SMTP settings and branch-specific DIAGNOSIS_ENABLED. No credential values recorded.


## Readiness percentage and conversion layout
- Added Encore checklist percentage: phone/hours/website 20 each, rating/5*25, review count 0/1/30/100 boundaries 0/5/10/15. Round only final sum. Unconfirmed values score zero with explicit uncertainty; this is not Google score, conversion, rank or ROI.
- Added text-labelled three-state overview (confirmed basics, conversion-path check, review/revisit unknown). No fabricated loss percentage or poor-state red flag for unknown data.
- Top report CTA anchors to lower followup form; existing mail/consent flow unchanged. Reply-management status is explicitly stage-two scope subject to accessible reviews and period. No new free/no-sales-contact promises.
- Print/PDF button invokes browser print. A4 stylesheet prints Encore analysis with source reference/calculation rubric, excludes contact forms, raw Google review/photo/metric section and controls. Page count depends on content and browser; no guaranteed two-page output.
- Verification: 14 mocked server tests plus DOM checks for percentage, traffic-light labels, anchor, print invocation and stage-two form. Physical print/PDF pagination and new live screenshots have not been verified. Production unchanged.


## Stage-two intake finalized
- Primary displayed sequence: 진단 신청 → 구글 관리자 권한 수락 → 2차 정밀 진단표 무료 수령. Contact and consent form follows this prominent three-step guide.
- User confirmed consultation followed by free stage-two diagnosis. Explain manual analysis after approval; no instant report, no all-data guarantee and no no-sales-contact promise.
- Consent includes email/phone contact for report delivery, permission guidance and service proposals. Fixed-inbox staff email includes this consent and manual processing instructions. No automated invitation or internal metrics retrieval added.
- Stage-two followup remains on the same preview-only branch. Existing 14 server tests and DOM interaction check pass; live stage-two submission and delivery still require confirmation in the signed-in preview.


## Reference layout for stage-two application
- Matched user reference structure: dynamic rating hook, free-after-consultation subtitle, prominent three step icon cards, compact explanation, email/phone/consent, pink submit button.
- Rating is from selected report; null rating uses search-customer headline. Cards stay three columns on normal mobile widths, stack below 360px.
- No changes to submission API, email recipient, credentials or production. 14 mocked tests and DOM checks pass. Visual browser verification is not complete.


## Manual stage-two report builder
- Added stage-two-report.html and stage-two-report.js, independent staff-side template. Columns: diagnosis item / current verified figures / Encore improvement proposal.
- Blank initial values; no invented real data, sample metrics or comparison promises. Staff enters store, real period/source, conclusion, metrics and editable suggestions. Seven rows: impressions, call clicks, directions, website clicks, separately sourced coupon clicks, queries with actual period, replies with inspected-review scope.
- Reply percentage requires positive review denominator; zero reviews are not 0% reply rate. Explicit 0 stays 0; unknown stays unknown. Review replies cannot exceed reviewed count. Coupon/query sources or periods required where entered.
- No network calls, DB, localStorage, sharing URL parameters, automated GBP access or email sends. Inputs vanish on refresh/close. Review and use browser print/PDF to deliver manually. Not linked from customer navigation; existing preview access control unchanged.
- Syntax and DOM checks passed: seven rows, safe rendering, blank/zero distinction, review ratio, invalid dates/ranges, missing source/period handling, editable proposals, stale print prevention and print invocation. Browser layout/PDF pagination not visually verified. Existing app unchanged.


## Scope correction: stage-two table belongs in the application
- User clarified that stage two is performed manually after consultation: owner extracts Google data and uses findings for sales. Homepage only explains and receives applications.
- Removed the unnecessary stage-two-report.html / stage-two-report.js builder. No existing customer entry points linked to it.
- Added default six-row table directly inside followup-panel: item / actual figures (to be checked after approval) / illustrative Encore proposals. Clearly labelled as scope guidance, not a completed result or promised improvement.
- Kept three-step request/approval/free-report guide and existing contact-consent/email flow. No extra API calls or data storage.


## Production rollout preparation
- User explicitly requested main-domain launch. Existing production rollback candidate: dpl_HEVP53Y7XJAfeWb2J2F9fYWRZQqr / main a21dfa9. PR #6 contains homepage/diagnosis files only; no backend/store app changes.
- Added diagnosis-specific privacy disclosure without changing existing SMS terms.
- Added in-memory production burst control: 12 valid POST requests per source per minute, 60 per warm instance/minute. Hash source identifiers; do not persist. This is not a global rate limiter or billing ceiling; Google quotas remain separate. No paid firewall resource added.
- Credentials are extended to production using environment metadata edits; secret values are neither retrieved nor recorded. Production DIAGNOSIS_ENABLED is separate from branch-only Preview flag.
