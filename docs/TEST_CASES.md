# Trust Security Scanner — Test Cases

V2.9 ~ V2.11 기능 검증을 위한 테스트 케이스 문서.
작성일: 2026-02-26

---

## 환경 정보

| 환경 | URL |
|------|-----|
| Frontend (Vercel) | https://www.trust-scan.me |
| Backend (Cloud Run) | https://trust-backend-knnd76vaqq-du.a.run.app |
| MCP Server (Cloud Run) | https://trust-mcp-knnd76vaqq-du.a.run.app/mcp |
| Supabase | Project ID: `sdqhirgvqplcdjmgbjxj` |

### 사전 조건

- Pro 구독 계정 1개 (AI 분석, 스케줄 등 Pro 기능 테스트용)
- Free 계정 1개 (무료 기능 범위 확인용)
- Claude Code 또는 Cursor IDE (MCP 리소스 테스트용)
- Chrome/Edge 브라우저 (Notification API 지원)

---

## V2.9 — MCP Resources

### TC-MCP-01: 리소스 목록 확인

**목적**: MCP 서버가 3개 리소스를 정상 노출하는지 확인
**도구**: Claude Code CLI

```bash
# Claude Code에서 MCP 서버가 등록되어 있는 상태에서
claude mcp list
```

**기대 결과**: `trust-security` 서버 아래 다음 리소스가 표시됨
- `trust://scans/latest`
- `trust://scans/history`
- `trust://security/posture`

---

### TC-MCP-02: trust://scans/latest 읽기

**목적**: 최신 스캔 결과가 정상 반환되는지 확인
**방법**: Claude Code에서 대화로 테스트

```
"내 최근 스캔 결과 알려줘" (리소스를 자동 참조하는지 확인)
```

또는 직접 API 호출:
```bash
curl -s "https://trust-backend-knnd76vaqq-du.a.run.app/api/scans/recent?limit=1" | python3 -m json.tool
```

**기대 결과**:
- Target URL, Score, Grade, Vulnerabilities 수, Date, Scan ID가 포함된 텍스트 반환
- 스캔 기록이 없는 경우 "No scans found" 메시지

---

### TC-MCP-03: trust://scans/history 읽기

**목적**: 최근 10개 스캔 히스토리 반환 확인

```bash
curl -s "https://trust-backend-knnd76vaqq-du.a.run.app/api/scans/recent?limit=10" | python3 -m json.tool
```

**기대 결과**:
- 최대 10개 스캔 항목이 최신순으로 정렬
- 각 항목에 target_url, score, grade, created_at 포함

---

### TC-MCP-04: trust://security/posture 읽기

**목적**: 보안 상태 요약(평균 점수, 트렌드, 등급 분포) 확인

**기대 결과**:
- Total scans, Average score, Trend (Improving/Declining/Stable), Grade distribution, Best/Worst score 포함
- 스캔 4개 이상이면 트렌드 계산됨 (최근 절반 vs 이전 절반 비교)
- 스캔 4개 미만이면 "Not enough data"

---

### TC-MCP-05: MCP 가이드 페이지 UI 확인

**목적**: https://www.trust-scan.me/mcp 페이지가 갱신되었는지 확인

**확인 항목**:
- [ ] 버전 배지가 `v2.1` 표시
- [ ] "9 tools + 3 resources available instantly" 문구
- [ ] "Available Tools & Resources" 섹션에 6개 카테고리 (URL Scanning, Repo Scanning, Code Analysis, Fix Planning, Resources)
- [ ] Resources 카테고리에 3개 리소스 카드 (각각 "New" 배지)
- [ ] "How to Use" 섹션에 5개 사용 예시 카드
- [ ] 마지막 예시 "Auto-context with Resources"에 3개 리소스 URI 나열

---

## V2.10 — Browser Notifications

### TC-NOTIF-01: 알림 토글 렌더링

**목적**: 헤더에 벨 아이콘이 표시되는지 확인
**방법**: https://www.trust-scan.me 접속

**확인 항목**:
- [ ] 헤더 nav 영역(Sign in 버튼 왼쪽)에 벨 아이콘 버튼 존재
- [ ] 기본 상태: `text-white/70` Bell 아이콘 + `border-white/15` 테두리
- [ ] Sign in 버튼과 동일한 `rounded-lg` 모서리 곡률
- [ ] 두 버튼 사이 간격이 `gap-2` (8px)
- [ ] 마우스 호버 시 설명 팝오버 표시 ("Scan notifications" 제목 + 기능 설명)

---

### TC-NOTIF-02: 권한 요청 → 허용

**목적**: 알림 권한 요청 및 활성화 확인
**방법**: 벨 아이콘 클릭

**기대 결과**:
1. 브라우저 알림 권한 팝업 표시
2. "허용" 클릭 후:
   - 아이콘이 neon-cyan BellRing으로 변경
   - `border-neon-cyan/40` + `bg-neon-cyan/10` 배경 (glow 없음)
   - 버튼 우상단에 작은 cyan dot indicator 표시
   - 호버 시 팝오버 제목이 "Notifications enabled"로 변경
   - `localStorage`에 `trust-notifications-enabled: "true"` 저장됨

**검증**: DevTools > Application > Local Storage에서 확인

---

### TC-NOTIF-03: 권한 요청 → 거부

**목적**: 알림 권한 거부 시 UI 확인
**사전 조건**: 브라우저 설정에서 알림을 "차단"으로 설정

**기대 결과**:
- 아이콘이 빨간색 BellOff + `border-red-400/20` 테두리
- 클릭 불가 (cursor-not-allowed)
- 호버 시 팝오버 제목 "Notifications blocked" + 브라우저 설정 안내 메시지

---

### TC-NOTIF-04: 활성 상태에서 토글 OFF

**목적**: 알림을 다시 끌 수 있는지 확인
**사전 조건**: TC-NOTIF-02에서 알림 활성화 완료

**방법**: 벨 아이콘 다시 클릭

**기대 결과**:
- 아이콘이 `text-white/70` Bell로 복귀, cyan dot 사라짐
- `localStorage`의 `trust-notifications-enabled`가 `"false"`

---

### TC-NOTIF-05: 스캔 완료 시 알림 발송 (탭 비활성)

**목적**: 스캔 완료 시 브라우저 알림이 뜨는지 확인
**사전 조건**: 알림 활성화(TC-NOTIF-02 완료)

**방법**:
1. URL 스캔 시작 (예: `http://testphp.vulnweb.com`)
2. 스캔 진행 중 **다른 탭으로 이동** 또는 **다른 윈도우/Space로 전환** (macOS 전체화면 포함)
3. 스캔 완료까지 대기 (~1-2분)

**기대 결과**:
- 데스크톱 알림 표시:
  - 제목: "Trust Security — Scan Complete"
  - 본문: `{target} — Score: {점수} ({등급})`
- 알림 클릭 시 Trust 탭으로 포커스 이동

**동작 원리 참고**:
- 탭이 hidden이면 `requestAnimationFrame` 대신 즉시 `onComplete` 호출
- `setTimeout` 폴링은 hidden 탭에서 ~1초 간격으로 throttle되지만 계속 동작
- `visibilitychange` 리스너로 탭 복귀 시 즉시 폴링 재개 (5분+ 장기 스캔 대응)

---

### TC-NOTIF-06: 탭 활성 상태에서는 알림 미발송

**목적**: 사용자가 이미 화면을 보고 있을 때는 알림이 뜨지 않는지 확인

**방법**:
1. 알림 활성화 상태에서 스캔 시작
2. Trust 탭에 **머물러 있으면서** 스캔 완료 대기

**기대 결과**:
- 브라우저 알림이 **뜨지 않음** (`document.visibilityState !== "hidden"` 조건)
- 대신 진행률 100% 애니메이션 → 대시보드 전환이 화면에 보임

---

### TC-NOTIF-07: 페이지 새로고침 후 상태 유지

**목적**: localStorage 기반 상태 지속성 확인

**방법**: 알림 활성화 후 페이지 새로고침

**기대 결과**:
- 새로고침 후에도 벨 아이콘이 neon-cyan BellRing + cyan dot 상태 유지
- 별도 권한 재요청 없음

---

### TC-NOTIF-08: 호버 팝오버 UX

**목적**: 알림 설명 팝오버가 자연스럽게 동작하는지 확인

**확인 항목**:
- [ ] 벨 버튼 호버 시 우측 정렬 팝오버 표시
- [ ] 팝오버 위로 마우스를 옮겨도 팝오버 유지 (150ms delay)
- [ ] 마우스가 벨 + 팝오버 영역을 완전히 벗어나면 닫힘
- [ ] 팝오버 내용: 기능 설명 + "Desktop browsers only" 안내

---

## V2.11 — Weekly Email Digest

### TC-DIGEST-01: Notification Settings API — 인증 없이 호출

**목적**: 인증 없이 API 호출 시 401 반환 확인

```bash
curl -s https://trust-backend-knnd76vaqq-du.a.run.app/api/notifications/settings
```

**기대 결과**: `{"status":401, "detail":"Authorization required"}`

---

### TC-DIGEST-02: Notification Settings API — GET (기본값)

**목적**: 신규 유저의 기본 알림 설정 확인

```bash
curl -s https://trust-backend-knnd76vaqq-du.a.run.app/api/notifications/settings \
  -H "Authorization: Bearer {ACCESS_TOKEN}"
```

**기대 결과**:
```json
{
  "digest_enabled": false,
  "digest_email": null,
  "digest_frequency": "weekly"
}
```

---

### TC-DIGEST-03: Notification Settings API — PUT (설정 변경)

**목적**: 다이제스트 설정을 활성화하고 저장되는지 확인

```bash
curl -s -X PUT https://trust-backend-knnd76vaqq-du.a.run.app/api/notifications/settings \
  -H "Authorization: Bearer {ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"digest_enabled": true, "digest_email": "test@example.com", "digest_frequency": "weekly"}'
```

**기대 결과**:
- 200 응답
- Supabase `users` 테이블에서 해당 유저의 `digest_enabled=true`, `digest_email="test@example.com"` 확인

**검증 (Supabase SQL)**:
```sql
SELECT id, digest_enabled, digest_email, digest_frequency
FROM public.users WHERE id = '{USER_ID}';
```

---

### TC-DIGEST-04: Notification Settings API — 유효성 검증

**목적**: 잘못된 frequency 값 거부 확인

```bash
curl -s -X PUT https://trust-backend-knnd76vaqq-du.a.run.app/api/notifications/settings \
  -H "Authorization: Bearer {ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"digest_frequency": "hourly"}'
```

**기대 결과**: `400 Bad Request` — "digest_frequency must be 'weekly' or 'daily'"

---

### TC-DIGEST-05: DigestSection UI — 기본 렌더링

**목적**: 대시보드에 다이제스트 섹션이 표시되는지 확인
**사전 조건**: 로그인 상태에서 스캔 완료 후 대시보드 진입

**확인 항목**:
- [ ] ScheduleSection 아래에 "Weekly Security Digest" 섹션 존재
- [ ] Mail 아이콘 + 제목 표시
- [ ] 설명 텍스트: "Get a weekly email summarizing..."
- [ ] 토글 스위치 (기본: OFF)

---

### TC-DIGEST-06: DigestSection UI — 토글 ON → 이메일 입력 → 저장

**방법**:
1. 토글 스위치 클릭 → ON
2. 이메일 입력 필드가 나타남
3. 이메일 입력 (예: `me@example.com`)
4. "Save Settings" 버튼 클릭

**기대 결과**:
- 버튼이 "Saving..." → "Saved!" (체크 아이콘)으로 변경
- 2초 후 "Save Settings"로 복귀
- 페이지 새로고침 후에도 토글 ON + 이메일 유지

---

### TC-DIGEST-07: DigestSection UI — 이메일 미입력 시 저장 불가

**방법**: 토글 ON → 이메일 필드 비워둔 채 Save 버튼 확인

**기대 결과**: Save 버튼이 `disabled` 상태 (클릭 불가)

---

### TC-DIGEST-08: DigestSection UI — 비로그인 상태

**목적**: 로그인하지 않은 경우 다이제스트 섹션이 숨겨지는지 확인

**기대 결과**: DigestSection이 렌더링되지 않음 (`authToken`이 null이면 `return null`)

---

### TC-DIGEST-09: 주간 다이제스트 이메일 발송 (수동 트리거)

**목적**: 다이제스트 이메일이 정상 발송되는지 확인
**사전 조건**: TC-DIGEST-03에서 digest_enabled=true 설정 완료, 최근 7일 내 스캔 기록 존재

**방법** (관리자 API로 수동 트리거):
```bash
curl -s -X POST https://trust-backend-knnd76vaqq-du.a.run.app/api/cron/send-weekly-reports \
  -H "X-Admin-Secret: {ADMIN_SECRET}"
```

또는 스케줄러가 자동 실행할 때까지 대기 (매주 월요일 09:00 UTC)

**기대 결과**:
- 설정된 이메일 주소로 다이제스트 이메일 수신
- 이메일 내용 확인:
  - [ ] "Weekly Security Digest" 제목
  - [ ] 평균 점수 + 이번 주 스캔 수
  - [ ] 전주 대비 트렌드 (↑/↓/→)
  - [ ] 취약점 분류 테이블 (Critical/High/Medium/Low)
  - [ ] 최근 스캔 목록 (최대 5개, 타겟/점수/등급)
  - [ ] "View Dashboard" CTA 버튼 → https://www.trust-scan.me 링크
- 스캔 기록이 0건이면 이메일 미발송 (로그에 "weekly_digest_no_scans")

---

### TC-DIGEST-10: DB 마이그레이션 확인

**목적**: `users` 테이블에 새 컬럼이 정상 추가되었는지 확인

```sql
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'users'
  AND column_name IN ('digest_enabled', 'digest_email', 'digest_frequency');
```

**기대 결과**:
| column_name | data_type | column_default |
|------------|-----------|---------------|
| digest_enabled | boolean | false |
| digest_email | text | null |
| digest_frequency | text | 'weekly' |

---

## 문서 업데이트 확인

### TC-DOC-01: MCP 가이드 페이지

**URL**: https://www.trust-scan.me/mcp

- [ ] 버전 배지: v2.1
- [ ] 도구 수: "9 tools + 3 resources available instantly"
- [ ] Resources 카테고리 표시 (3개 리소스 카드, "New" 배지)
- [ ] "How to Use" 섹션 (5개 예시)
- [ ] OG 메타 태그에 "9 security tools + 3 context resources" (소스 확인 또는 SNS 공유 미리보기)

### TC-DOC-02: Pricing 페이지

**URL**: https://www.trust-scan.me/pricing

- [ ] Pro 기능 목록에 "Weekly security digest" 포함
- [ ] Pro 기능 목록에 "Browser notifications" 포함
- [ ] 총 Pro 기능 8개 (기존 6 + 신규 2)

### TC-DOC-03: README.md

**파일**: 프로젝트 루트 `README.md`

- [ ] MCP 도구 테이블 9개 항목 (scan_and_wait 포함, get_fix_suggestion 제거)
- [ ] MCP Resources 테이블 3개 항목
- [ ] 추가 기능 목록에 정기 스캔, 주간 다이제스트, 브라우저 알림 포함

### TC-DOC-04: ROADMAP.md

**파일**: `docs/ROADMAP.md`

- [ ] V2.9 (MCP Resources) ✅ 완료 표시
- [ ] V2.10 (Browser Notifications) ✅ 완료 표시
- [ ] V2.11 (Weekly Email Digest) ✅ 완료 표시
- [ ] V2.6 참고 메모: "V2.11에서 완성" 문구
- [ ] Next Steps에 V3.0만 남아있음

---

## Quick Smoke Test 체크리스트

배포 직후 5분 내 확인할 수 있는 핵심 항목:

| # | 항목 | 방법 | Pass |
|---|------|------|------|
| 1 | MCP 리소스 응답 | `curl /api/scans/recent?limit=1` → 200 | [ ] |
| 2 | Notification Settings API 인증 | `curl /api/notifications/settings` → 401 | [ ] |
| 3 | 프론트 빌드 정상 | https://www.trust-scan.me 접속 → 에러 없음 | [ ] |
| 4 | 벨 아이콘 렌더링 | 랜딩 헤더에 Bell 아이콘 표시 | [ ] |
| 5 | MCP 페이지 버전 | /mcp 페이지에 v2.1 배지 | [ ] |
| 6 | Digest 섹션 렌더링 | 로그인 후 대시보드에 "Weekly Security Digest" 표시 | [ ] |
