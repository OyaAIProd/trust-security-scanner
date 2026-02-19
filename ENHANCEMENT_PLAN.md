# Trust Security Scanner — 고도화 로드맵

> **최종 업데이트**: 2026-02-18
> **현재 버전**: Phase 2 Stripe 결제 연동 완료
> **롤백 포인트**: `v1.0.0-stable` 태그 (P0 이전), `164e7a4` (P2 적용 직전), `27ed6b1` (P2-9/P2-10 완료 직전)

---

## 1. 서비스 개요

Trust는 인디 개발자를 위한 AI 기반 웹 보안 스캐너입니다.
URL을 입력하면 Nuclei로 취약점을 탐지하고, Claude AI가 한국어로 원인 분석 + 수정 코드를 제공합니다.

| 레이어 | 기술 | 배포 |
|--------|------|------|
| Frontend | Next.js 16, React 19, TailwindCSS 4 | Vercel |
| Backend | FastAPI, Python 3.11, Nuclei v3.3.7 | Cloud Run (asia-northeast3) |
| Database | Supabase (PostgreSQL + RLS) | Supabase Cloud |
| AI | Anthropic Claude Sonnet 4 | API |
| MCP | FastMCP, Streamable HTTP | Cloud Run |

**프로덕션 URL**:
- Frontend: `https://trust-security.vercel.app`
- Backend: `https://trust-backend-knnd76vaqq-du.a.run.app`

---

## 2. 완료된 고도화 작업

### P0 — 보안/안정성 긴급 수정 (2026-02-16 완료)

> P0의 목적: **"보안 스캐너"라는 제품 정체성에 부합하는 최소한의 보안 수준 확보.**
> 보안 제품이 자체적으로 보안 취약점을 갖고 있으면 사용자 신뢰를 얻을 수 없다.

#### P0-1. 가짜 비동기 수정 — 서버 동시 처리 능력 확보

- **문제**: Supabase/Anthropic SDK는 동기(sync) 라이브러리인데, `async def` 안에서 직접 호출하고 있었다. Python asyncio의 이벤트 루프가 매 DB/API 호출마다 블로킹되어, 동시에 여러 사용자가 스캔을 요청하면 앞 사람의 DB 쿼리가 끝날 때까지 뒷 사람은 대기해야 했다.
- **해결**: 31개 동기 호출을 모두 `asyncio.to_thread()`로 래핑하여 별도 스레드에서 실행.
- **영향**: 동시 요청 처리가 직렬에서 병렬로 전환. 해커톤 데모에서 여러 심사위원이 동시에 스캔해도 서버가 멈추지 않는다.
- **파일**: `supabase_client.py`, `claude_analyzer.py`

#### P0-2. CORS 도메인 제한 — 크로스사이트 공격 차단

- **문제**: `allow_origin_regex=r"https://.*\.vercel\.app"`로 설정되어 있어, 누구든 `.vercel.app`으로 끝나는 도메인을 만들면 Trust API에 인증된 요청을 보낼 수 있었다. 이는 CSRF 공격의 통로가 된다.
- **해결**: 프로덕션에서는 환경변수 `ALLOWED_ORIGINS`에 명시된 도메인만 허용. 개발 환경에서만 regex 유지.
- **영향**: 승인되지 않은 외부 사이트에서 Trust API를 악용할 수 없다.
- **파일**: `main.py`

#### P0-3. 글로벌 예외 핸들러 + 에러 메시지 차단

- **문제**: 에러 발생 시 `str(e)`를 그대로 HTTP 응답으로 반환. Python 예외 메시지에는 DB 테이블 이름, 내부 IP, 파일 경로 등 공격자에게 유용한 정보가 포함될 수 있다.
- **해결**: `@app.exception_handler(Exception)` 글로벌 핸들러 등록. 사용자에게는 "Internal server error"만 반환하고, 상세 에러는 서버 로그에만 기록.
- **영향**: 내부 구조 노출을 차단하여 공격 표면(attack surface)을 줄였다.
- **파일**: `main.py`, `scan.py`, `repo_scan.py`

#### P0-4. CSP unsafe-eval 제거 — XSS 방어 복원

- **문제**: Content-Security-Policy에 `'unsafe-eval'`이 포함되어 있었다. 이는 `eval()` 실행을 허용하므로, XSS 취약점이 있을 경우 공격자가 임의 JavaScript를 실행할 수 있다. **보안 스캐너가 XSS 방어를 스스로 해제한 상태**였다.
- **해결**: `unsafe-eval` 제거. `unsafe-inline`만 유지 (TailwindCSS 런타임에 필요).
- **영향**: XSS 공격 시 `eval()` 기반 페이로드가 CSP에 의해 차단된다.
- **파일**: `next.config.js`

#### P0-5. API 재시도 로직 — 네트워크 불안정 대응

- **문제**: API 호출이 1회 실패하면 스캔 전체가 실패로 처리됐다. 모바일 네트워크나 일시적 서버 부하 상황에서 사용자가 재스캔을 수동으로 해야 했다.
- **해결**: exponential backoff 방식의 3회 재시도 (1초 → 2초 → 4초 간격) + 15초 타임아웃 + AbortController.
- **영향**: 일시적 네트워크 에러에서 자동 복구. 스캔 완료율이 높아지고 사용자 이탈이 줄어든다.
- **파일**: `lib/api.ts`

#### P0-6. SSR 분리 — 검색엔진 노출 확보

- **문제**: `app/page.tsx` 전체가 `"use client"`로 선언되어, 서버에서는 빈 HTML이 반환됐다. Google 검색 크롤러가 페이지 콘텐츠를 인덱싱할 수 없었다.
- **해결**: `page.tsx`를 Server Component로 변환하고, 인터랙티브 UI를 `client-app.tsx` Client Component로 분리.
- **영향**: 검색 엔진에 "Trust - AI-Native Security for Indie Devs" 타이틀과 설명 텍스트가 노출되어 오가닉 트래픽 유입이 가능해졌다.
- **파일**: `app/page.tsx`, `components/trust/client-app.tsx` (신규)

#### P0에서 추가 구현 (P1에서 예정이었으나 선행 완료)

| 항목 | 설명 |
|------|------|
| stuck scan 복구 | 서버 재시작 시 "processing" 상태로 고착된 스캔을 자동으로 "failed" 전환 |
| 동적 OG 이미지 | `/report/[scanId]` 공유 시 점수+등급이 포함된 미리보기 카드 자동 생성 |
| Hero 섹션 강화 | "무료 AI 보안 스캐너" 서브헤드라인 + X/LinkedIn 공유 버튼 추가 |
| `lang="ko"` | HTML lang 속성 수정으로 스크린리더와 검색엔진의 한국어 인식 개선 |

---

### P1 — 코드 품질 + 성능 + 접근성 고도화 (2026-02-16 완료)

> P1의 목적: **제품의 기술적 완성도를 심사 기준에 부합하는 수준으로 끌어올리기.**
> 해커톤 심사에서 "코드 품질", "접근성", "성능 최적화"는 핵심 평가 항목이다.
> 또한, 서비스가 성장할 때 유지보수가 가능한 구조로 전환하는 것이 목적이다.

#### P1-1. AI 분석 병렬화 — 분석 속도 5배 향상

- **문제**: `analyze_batch()`가 취약점을 하나씩 순차 분석. 취약점 20개를 Claude API로 분석하면 20번의 직렬 API 호출로 약 40초 소요.
- **해결**: `asyncio.gather()` + `asyncio.Semaphore(5)`로 최대 5개 동시 분석. 개별 실패 시 해당 항목만 기본 분석 결과로 대체.
- **영향**: 분석 소요 시간이 40초 → 약 8초로 단축. 데모에서 AI 분석 버튼 클릭 후 결과가 빠르게 나타난다.
- **파일**: `claude_analyzer.py`

#### P1-2. Rate Limiter 메모리 누수 수정 — 서버 안정성 확보

- **문제**: 요청한 IP의 타임스탬프를 저장하는 딕셔너리에서, 만료된 엔트리가 삭제되지 않았다. 장시간 운영 시 메모리가 계속 증가하여 Cloud Run 인스턴스가 OOM(Out of Memory)으로 재시작될 수 있었다.
- **해결**: 매 요청 시 빈 엔트리 즉시 삭제 + 100번째 요청마다 전체 딕셔너리를 스위프하는 `_full_cleanup()` 추가.
- **영향**: 메모리 사용량이 일정하게 유지되어 Cloud Run의 4GB 메모리 내에서 안정적으로 운영 가능.
- **파일**: `limiter.py`

#### P1-4. DashboardView 컴포넌트 분할 — 유지보수 가능한 구조

- **문제**: `dashboard-view.tsx`가 1,476줄의 "God Component". 점수 표시, 필터, 취약점 목록, 차트, 배지, 내보내기, 정기 스캔까지 모든 기능이 한 파일에 있었다. 수정할 때 관련 없는 코드에 영향을 줄 위험이 높고, 코드 리뷰도 사실상 불가능한 크기.
- **해결**: 7개 서브 컴포넌트로 분할하여 `components/trust/dashboard/` 디렉토리에 배치.

  | 컴포넌트 | 줄수 | 역할 |
  |----------|------|------|
  | ScoreCard | 104 | 보안 점수 게이지 + 등급 표시 |
  | BenchmarkChart | 92 | 벤치마크 비교 막대 차트 |
  | FilterBar | 141 | 심각도/유형 필터 + 검색 |
  | VulnerabilityList | 491 | 취약점 목록 (펼치기/접기) |
  | ExportPanel | 106 | SNS 공유 + PDF/CSV 내보내기 |
  | BadgeSection | 95 | Trust 배지 발급/미리보기 |
  | ScheduleSection | 223 | 정기 스캔 등록/관리 |

- **영향**: 각 컴포넌트가 독립적으로 수정/테스트 가능. 부모(`dashboard-view.tsx`)는 576줄로 감소.
- **파일**: `dashboard-view.tsx`, `dashboard/*.tsx` (7개 신규)

#### P1-5. ARIA 접근성 추가 — 웹 접근성 기본 충족

- **문제**: 전체 프로젝트에 ARIA 속성이 0건. 스크린리더 사용자는 스캔 진행 상태, 필터 상태, 취약점 목록을 전혀 인식할 수 없었다. 웹 접근성 지침(WCAG) 미준수.
- **해결**: 11개 파일에 ARIA 속성 추가.

  | ARIA 속성 | 적용 위치 | 목적 |
  |-----------|-----------|------|
  | `role="progressbar"` + `aria-valuenow` | 스캔 진행률, 점수 게이지 | 수치 정보 전달 |
  | `role="tablist"` / `role="tab"` | URL/GitHub 탭, 히스토리 필터 | 탭 네비게이션 인식 |
  | `role="toolbar"` + `aria-pressed` | 심각도 필터 버튼 | 토글 상태 전달 |
  | `aria-expanded` | 취약점 펼치기/접기 | 열림/닫힘 상태 |
  | `aria-live="polite"` | 스캔 로그, 뷰 전환 | 동적 콘텐츠 변경 알림 |
  | `role="alert"` | 에러 메시지 | 즉시 알림 |
  | `role="menu"` / `role="menuitem"` | 내보내기 드롭다운 | 메뉴 구조 인식 |

- **영향**: 스크린리더 사용자가 서비스의 핵심 기능을 사용할 수 있게 됨. WCAG 2.1 Level A 기본 요건 충족에 근접.

#### P1-6. 번들 최적화 — 초기 로딩 속도 개선

- **문제**: 사용하지 않는 Radix UI 패키지 26개가 번들에 포함, recharts(차트 라이브러리)가 초기 로딩에 포함, framer-motion 전체가 로드됨.
- **해결**:

  | 최적화 항목 | Before | After |
  |-------------|--------|-------|
  | Radix UI 패키지 | 27개 | 1개 (`react-slot`만 유지) |
  | recharts | 초기 번들에 포함 | `next/dynamic` lazy load (SSR off) |
  | framer-motion | 전체 로드 | `LazyMotion` + `domAnimation` (필요한 기능만) |
  | 스캔 로그 | 무한 증가 | FIFO 50개 제한 |
  | package.json name | `my-v0-project` | `trust-scanner` |

- **영향**: 초기 JavaScript 번들 크기 감소 → 첫 페이지 로딩 속도 개선. 특히 모바일 환경에서 체감 차이가 크다.

#### P1-7. 프로덕션 CORS 핫픽스 — 스캔 0% 버그 해결 (2026-02-17)

- **문제**: P0-2에서 CORS를 `ALLOWED_ORIGINS` 환경변수로 제한했으나, Cloud Run 배포 워크플로우에 해당 환경변수가 누락되어 있었다. 결과적으로 프로덕션에서 `trust-security.vercel.app`의 모든 API 요청이 CORS에 의해 차단되어, 스캔 시작은 되지만 진행률이 영원히 0%에 머무는 현상 발생.
- **해결**: `deploy-backend.yml`에 `ALLOWED_ORIGINS=https://trust-security.vercel.app` 환경변수 추가 + `main.py` 기본 오리진 목록에 프로덕션 도메인 포함 (이중 안전장치).
- **영향**: 프로덕션 스캔이 정상 동작 (0% → 3% → 10% → 완료 확인됨).
- **파일**: `.github/workflows/deploy-backend.yml`, `backend/app/main.py`

#### P1-8. CSP connect-src 파싱 에러 수정 (2026-02-17)

- **문제**: Vercel에 설정된 `NEXT_PUBLIC_API_URL` 환경변수에 trailing newline(`\n`)이 포함되어, CSP `connect-src` 디렉티브에 `%0A`가 삽입됨. 브라우저가 해당 소스를 무효로 처리하여 콘솔 에러 발생.
- **해결**: `next.config.js`에서 `.trim()` 적용.
- **영향**: CSP 파싱 에러 제거.
- **파일**: `next.config.js`

---

### P2 — 코드 인프라 + API 표준화 + FE 정리 (2026-02-17 완료)

> P2의 목적: **백엔드 인프라를 프로덕션 수준으로 격상하고, 프론트엔드 코드 품질을 높이며, 테스트 안전망을 확보.**
> 구조화 로깅, 설정 관리, API 버전 관리, 에러 표준화는 서비스가 안정적으로 운영되기 위한 필수 인프라다.

#### P2-2. pytest 통합 테스트 — 핵심 로직 안전망 확보

- **문제**: 테스트가 0건. 점수 계산, URL 검증, AI 응답 파싱 등 핵심 로직이 리팩토링 시 깨지는지 알 수 없었다.
- **해결**: 94개 pytest 테스트 작성 (전량 통과, 2.13초).

  | 테스트 모듈 | 테스트 수 | 대상 |
  |-------------|-----------|------|
  | `test_score.py` | 20 | `calculate_score()` — 등급, 캡, INFO 오버라이드, edge case |
  | `test_validators.py` | 15 | `validate_scan_target()` — URL, 차단 호스트, private IP, SSRF |
  | `test_claude_analyzer.py` | 22 | AI 응답 파싱, markdown 코드블록, category/complexity 정규화 |
  | `test_nuclei_scanner.py` | 15 | JSONL 파싱, 명령어 빌드, 스캔 모드 설정 |
  | `test_supabase_client.py` | 22 | summary 계산, percentile, mock CRUD |

- **영향**: `python3 -m pytest tests/`로 핵심 로직 검증 가능. 외부 서비스 의존 없이 전량 로컬 실행.
- **파일**: `backend/tests/` (6개 신규), `backend/requirements.txt`

#### P2-3. API 설계 개선 — v1 prefix, cursor 페이지네이션, RFC 7807

- **문제**: API에 버전 관리 없음, offset 페이지네이션(비효율), 에러 형식 비표준.
- **해결**:
  1. **`/api/v1/` prefix**: 모든 라우트를 `/api/v1/`과 `/api/`에 이중 등록. Legacy `/api/` 라우트에 `Deprecation: true`, `Sunset: 2026-06-01` 헤더 자동 추가.
  2. **Cursor 페이지네이션**: `GET /api/v1/scans/recent?cursor=...&limit=20` → `{items, next_cursor, has_more}` 응답. Base64 인코딩된 `(created_at, id)` 커서로 안정적인 순서 보장.
  3. **RFC 7807 에러**: `application/problem+json` 콘텐츠 타입, `{type, title, status, detail, instance}` 표준 형식.
- **영향**: 프론트엔드는 기존 `/api/` 경로 그대로 사용 가능 (하위 호환). 새 클라이언트는 `/api/v1/` 사용 권장.
- **파일**: `main.py`, `scan.py`, `repo_scan.py`, `analyze.py`, `badge.py`, `schemas.py`, `supabase_client.py`, `error_handlers.py` (신규)

#### P2-4. 구조화 로깅 — Cloud Logging 연동

- **문제**: `print()` 기반 로깅. Cloud Logging에서 구조화된 검색/필터링 불가. 에러 발생 시 context(scan_id, client_ip 등) 부재.
- **해결**: `structlog` 도입. 프로덕션에서 JSON 출력, 개발에서 컬러 콘솔 출력.

  ```python
  # Before
  print(f"Scan started: {scan_id}")

  # After
  logger.info("scan_started", scan_id=scan_id, target=url, mode=mode)
  ```

- **영향**: Cloud Logging에서 `jsonPayload.scan_id = "abc-123"`으로 특정 스캔의 전체 로그를 추적 가능.
- **파일**: `logging_config.py` (신규), `main.py`, `scan.py`, `repo_scan.py`, `analyze.py`, `nuclei_scanner.py`, `notifier.py`, `scheduler.py`

#### P2-5. Config 개선 — pydantic-settings BaseSettings

- **문제**: `config.py`가 `os.getenv()`로 개별 변수를 읽는 방식. 타입 검증 없음, 필수 값 누락 시 런타임 에러.
- **해결**: `pydantic-settings.BaseSettings`로 전환. 타입 자동 변환, `.env` 파일 지원, 환경별 설정 분리.
- **주의사항**: `list[str]` 타입 필드는 pydantic-settings가 JSON 파싱을 시도하므로, `ALLOWED_ORIGINS` 같은 comma-separated 환경변수는 `str` 타입 + `@property`로 처리해야 한다 (P2 배포 시 이 문제로 한 번 롤백됨).
- **파일**: `config.py`

#### P2-6. CSS 변수 기반 색상 시스템 — 하드코딩 77곳 제거

- **문제**: `#00f3ff` (네온 시안) 등 색상값이 12개 컴포넌트에 77곳 이상 하드코딩. 색상 변경 시 모든 파일을 수작업으로 수정해야 했다.
- **해결**:
  1. `globals.css :root`에 CSS 커스텀 프로퍼티 정의 (`--neon-cyan`, `--severity-critical` 등)
  2. `tailwind.config.ts`에 `neon`, `severity` 색상 그룹 매핑
  3. 모든 하드코딩된 hex 값을 `text-neon-cyan`, `bg-severity-critical` 등 Tailwind 클래스로 교체
- **영향**: 색상 변경이 CSS 변수 1곳 수정으로 전체 반영. 다크모드 대응 구조 기반 마련.
- **파일**: `globals.css`, `tailwind.config.ts`, 12개 컴포넌트 파일

#### P2-7. sitemap.xml + robots.txt — SEO 완성

- **문제**: 검색 엔진이 사이트 구조를 파악할 수 없었다.
- **해결**: Next.js App Router의 `MetadataRoute` 타입 활용.
  - `app/sitemap.ts`: `/`, `/report` 경로 포함
  - `app/robots.ts`: `Allow: /`, `Disallow: /api/`, `Sitemap: https://trust-security.vercel.app/sitemap.xml`
- **영향**: Google/Bing 등 검색 엔진이 사이트 구조를 정확하게 크롤링. 프로덕션에서 정적 생성 확인됨.
- **파일**: `app/sitemap.ts` (신규), `app/robots.ts` (신규)

#### P2-8. 유틸 함수 정리 — 코드 중복 제거

- **문제**: URL 검증, 날짜 포맷 등 유틸 함수가 `landing-view.tsx` 등에 인라인 정의. 동일 로직이 여러 곳에 중복.
- **해결**:
  - `lib/validators.ts`: URL 검증, GitHub URL 파싱
  - `lib/formatters.ts`: 시간 표시, 취약점 합계 계산
- **영향**: 컴포넌트 코드 간결화, 유틸 함수 단독 테스트 가능.
- **파일**: `lib/validators.ts` (신규), `lib/formatters.ts` (신규), `landing-view.tsx`

---

## 3. 남은 작업

### P2 미완 (풀스택 기능)

| # | 영역 | 작업 | 목적 | 난이도 | 상태 |
|---|------|------|------|--------|------|
| P2-1 | Full | Supabase Auth 기반 인증 | 사용자별 스캔 이력 관리, Rate Limit을 사용자 단위로 전환 | 높음 | **완료** |
| P2-9 | Full | 리텐션 기능 | 주간 보안 리포트 이메일 (Resend API), 점수 트렌드 차트 | 높음 | **완료** |
| P2-10 | FE | 온보딩 | 첫 방문 3단계 가이드 투어, 보안 용어 툴팁 | 중간 | **완료** |

#### P2-1 완료 내역 — Phase 1 Auth (2026-02-18, 커밋 `c33cbcf`)
- `backend/app/api/auth.py`: `get_current_user` (선택적) + `require_auth` (필수) FastAPI 의존성. Supabase `client.auth.get_user(token)` 검증.
- `supabase_client.py`: `create_scan` / `create_repo_scan`에 `user_id: str | None = None` 파라미터 추가 → 스캔 레코드에 사용자 연결
- `scan.py` / `repo_scan.py`: `start_scan` / `start_repo_scan`에 `Depends(get_current_user)` 추가 (비회원도 스캔 가능, 로그인 시 user_id 저장)
- `supabase/migrations/001_auth_identity.sql`: `public.users` + `public.subscriptions` 테이블, RLS, `handle_new_user` 트리거, `scans`/`repo_scans`에 `user_id` 컬럼 추가 **(Supabase SQL 에디터에서 수동 실행 필요)**
- `lib/supabase.ts`: `createBrowserClient` 팩토리
- `app/auth/callback/route.ts`: GitHub OAuth 콜백 라우트 핸들러
- `components/trust/AuthButton.tsx`: 헤더 GitHub 로그인/로그아웃 드롭다운 (아바타 + 이메일 표시)
- `landing-view.tsx`: 헤더 nav에 AuthButton 추가
- **Vercel 환경변수 추가 필요**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **Supabase 설정 필요**: Dashboard → Authentication → Providers → GitHub OAuth 활성화

#### P2-9 완료 내역 (2026-02-18)
- `POST /api/cron/send-weekly-reports`: scheduled_scans 이메일 목록 기준 최근 7일 스캔 요약 발송 (`backend/app/main.py`)
- `deploy-backend.yml`에 `RESEND_API_KEY` 환경변수 추가
- `/history` 페이지: localStorage 스캔 이력 + 점수 트렌드 라인차트 (recharts, SSR off) + 이력 테이블 (`app/history/`)
- `sitemap.ts`에 `/history` 추가

#### P2-10 완료 내역 (2026-02-18)
- `OnboardingTour` 컴포넌트: 3단계 모달 (Globe→Bot→Shield), `localStorage["trust_onboarding_done"]` 최초 방문 감지 (`components/trust/OnboardingTour.tsx`)
- `VulnerabilityList`에 보안 용어 툴팁 10개 추가 (XSS, SSRF, SQLi, RCE, IDOR, LFI, Open Redirect, CSRF, XXE, SQL Injection)

#### Phase 2 Stripe 결제 연동 완료 내역 (2026-02-18)

**BE (7개 파일)**
- `backend/requirements.txt`: `stripe>=7.0.0` 추가
- `backend/app/config.py`: `stripe_secret_key`, `stripe_webhook_secret`, `stripe_price_monthly`, `stripe_price_yearly`, `launch_coupon_code` 추가
- `backend/app/services/supabase_client.py`: `get_user`, `update_user`, `get_subscription_by_user`, `upsert_subscription` 4개 메서드 추가
- `backend/app/api/routes/billing.py` (신규): `POST /billing/create-checkout` (Stripe Checkout 세션), `POST /billing/customer-portal` (구독 관리 포털)
- `backend/app/api/routes/billing_webhook.py` (신규): `POST /webhooks/stripe` — 시그니처 검증 + 이벤트 처리 (checkout.session.completed, subscription.updated/deleted, invoice.payment_failed)
- `backend/app/main.py`: billing/billing_webhook 라우터 등록 (/api + /api/v1 + /webhooks)
- `.github/workflows/deploy-backend.yml`: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_MONTHLY, STRIPE_PRICE_YEARLY 환경변수 추가

**FE (4개 파일)**
- `lib/subscription.ts` (신규): `useSubscription()` hook — Supabase에서 plan/first_scan_used 조회, onAuthStateChange 실시간 반영
- `lib/api.ts`: `createCheckoutSession()`, `createCustomerPortal()` 추가 (retries: 0)
- `components/trust/UpgradeModal.tsx` (신규): 월간($9.9 오픈이벤트)/연간($99) 탭, Pro 기능 비교, glass 다크 테마, GitHub OAuth 연동
- `components/trust/client-app.tsx`: checkout success/cancel 처리 (`CheckoutHandler` Suspense 컴포넌트), toast 알림, URL 파라미터 자동 제거

**수동 설정 필요 (Stripe 대시보드)**
1. stripe.com 가입 → Products 생성: "Trust Pro Monthly" $12/월, "Trust Pro Yearly" $99/년
2. LAUNCH2026 쿠폰 생성: 17.5% off, max_redemptions=100, once
3. Customer Portal 활성화 (Settings → Billing → Customer portal)
4. Webhook 엔드포인트 등록: `https://trust-backend-knnd76vaqq-du.a.run.app/webhooks/stripe`
   - 이벤트: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.payment_failed
5. GitHub Secrets 추가: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_MONTHLY, STRIPE_PRICE_YEARLY

### P3 — 장기

| 작업 | 목적 |
|------|------|
| Cloud Tasks 장기 작업 분리 | 스캔 실행을 별도 워커로 분리하여 API 서버 부하 감소 |
| SSE/WebSocket 실시간 진행 | 폴링 대신 실시간 스캔 진행 알림 |
| GCP Secret Manager | 환경변수 대신 GCP 네이티브 시크릿 관리 |
| PWA 지원 | 오프라인 캐시, 홈 화면 설치 |
| GitHub App 연동 | PR 생성 시 자동 보안 스캔 + 리뷰 코멘트 |
| 팀 대시보드 | 조직 단위 취약점 현황 대시보드 |
| Redis 분산 Rate Limiting | 멀티 인스턴스 환경에서 일관된 요청 제한 |

### DB 스키마 개선 사항

| 항목 | 상태 | 해결 방법 |
|------|------|-----------|
| `vulnerabilities.template_id` 인덱스 | 미존재 | 인덱스 추가 |
| TEXT 타입 남용 (status, severity) | CHECK 미적용 | CHECK/ENUM 제약조건 추가 |
| 사용자 테이블 | **완료** | Phase 1에서 `public.users` + `public.subscriptions` 추가 (`001_auth_identity.sql`) |
| soft delete | 미구현 | `deleted_at` 컬럼 고려 |

---

## 4. 후임자를 위한 주의사항

### 배포 관련

1. **ALLOWED_ORIGINS 환경변수**: `deploy-backend.yml`에 반드시 포함해야 함. 누락 시 프론트엔드 API 호출이 CORS로 전량 차단됨 (P1-7에서 한 번 겪음).
2. **pydantic-settings와 list 타입**: `list[str]` 필드에 plain string 환경변수를 넣으면 JSON 파싱 에러 발생. `str` 타입 + property 패턴 사용 (P2-5 배포 시 한 번 겪음).
3. **Vercel 환경변수 trim**: `NEXT_PUBLIC_API_URL` 등 Vercel 환경변수에 trailing newline이 포함될 수 있음. `next.config.js`에서 `.trim()` 필수.

### 아키텍처 관련

4. **API 이중 라우팅**: 현재 `/api/`와 `/api/v1/` 모두 동일 핸들러를 호출. 프론트엔드는 `/api/`를 사용 중. `/api/v1/`으로 전환 후 legacy 라우트는 2026-06-01 이후 제거 예정.
5. **structlog 초기화 타이밍**: `get_logger()`는 모듈 수준에서 호출 가능하나, `setup_logging()`은 lifespan 내에서 호출됨. 앱 시작 전 로그는 structlog 기본 설정으로 출력됨.
6. **프론트엔드 색상**: `text-neon-cyan`, `bg-severity-critical` 등 커스텀 Tailwind 클래스 사용. `tailwind.config.ts`와 `globals.css :root` 참조.

### 테스트

7. **pytest 실행**: `cd backend && python3.11 -m pytest tests/ -v`
8. **외부 서비스 mock**: 모든 테스트는 unittest.mock으로 Supabase/Anthropic/DNS를 mock 처리. 실제 API 키 불필요.

---

## 5. 커밋 히스토리 (고도화 관련)

```
53dc893  fix: pydantic-settings allowed_origins 파싱 오류 수정
164e7a4  feat: P2 고도화 일괄 적용 - BE 인프라/API 표준화 + FE 색상/SEO/유틸 + 테스트
e3cf34d  docs: ENHANCEMENT_PLAN에 CORS/CSP 핫픽스 기록 추가
e497c13  fix: CSP connect-src 환경변수 줄바꿈 제거 (.trim())
46fa5ab  fix: CORS 설정 수정 - production에서 trust-security.vercel.app 허용
1c253c2  docs: 프로젝트 문서 정리 - outdated 문서 삭제 + ENHANCEMENT_PLAN 업데이트
d7cd324  feat: P1 고도화 일괄 적용 - DashboardView 분할 + ARIA 접근성 + 번들 최적화 + BE 성능
a63f1ae  feat: P0 고도화 일괄 적용 - BE 보안/성능 + FE 안정성/SEO + Growth UX
428f9a6  docs: Trust 서비스 고도화 계획서 작성
```

**변경 규모 (P0 + P1 + P2 합산)**:
- 수정 파일: 42개 (BE 15, FE 20, 설정 7)
- 신규 파일: 22개 (테스트 6, 컴포넌트 7, 유틸 2, 설정 3, SEO 2, 로깅 1, 에러핸들러 1)
- 코드: +4,112 / -2,975 (순증 1,137줄 — 테스트 + 인프라 코드가 추가됨)



---
2/18(수) 오전 11:48 최종 작업내용 (전임자)
전체 작업 요약                                                                    
                                                                                      
  1단계: 로컬 테스트                                                                  
                                                                                      
  - Frontend: npm run build 성공 (sitemap.xml, robots.txt 정적 생성)
  - Backend: 94/94 pytest 통과 (2.13초)                                               
                                                                                    
  2단계: 커밋 & 배포 & 프로덕션 검증

  - P2 일괄 커밋 (164e7a4): 42 files, +1682/-322
  - 핫픽스 1 (53dc893): pydantic-settings allowed_origins list 파싱 오류 수정
  - 핫픽스 2 (dfcd978): FE 응답 타입을 PaginatedResponse (items)에 맞게 수정
  - 문서 커밋 (04a8270): ENHANCEMENT_PLAN 최신화 + outdated HANDOFF_DOCUMENT 삭제

  프로덕션 검증:
  - Backend Cloud Run: health, v1 endpoints, deprecation headers, RFC 7807 에러 모두
  정상
  - Frontend Vercel: 스캔 전 과정 (입력 → 진행 → 결과) Playwright로 end-to-end 검증
  완료

  3단계: 문서 최신화

  - ENHANCEMENT_PLAN.md: P2 완료 기록, 후임자 주의사항 8개 항목 추가
  - backend/HANDOFF_DOCUMENT.md: outdated (2026-01-29) → 삭제

  발견 & 수정한 이슈 2건

  1. pydantic-settings list 파싱: list[str] 필드가 JSON 파싱 시도 → str + @property로
  해결
  2. FE 응답 타입 불일치: backend가 {items} 반환하는데 FE가 {scans} 기대 → 타입 수정