# Trust Security Scanner - 고도화 계획서

> **작성일**: 2026-02-16
> **기준 버전**: v1.0.0-stable (태그 기준)
> **분석 범위**: BE 코드베이스 전체 + FE 코드베이스 전체 + 서비스 UX/Growth

---

## 1. 현재 상태 요약

Trust Security Scanner는 AI 기반 웹 보안 스캐너로, P0~P2 기능이 프로덕션 배포된 상태입니다.

- **Backend**: FastAPI + Nuclei + Claude AI + Supabase (Python 3.11)
- **Frontend**: Next.js 16 + React 19 + Tailwind v4 (TypeScript strict)
- **Infra**: Vercel (FE) + Cloud Run asia-northeast3 (BE) + Supabase (DB)

### 강점
- TypeScript strict + any 사용 0건 (FE)
- SSRF 보호, RLS, Rate Limiting 기본 보안 구현 완료
- AI 캐시 시스템으로 Claude API 비용 최적화
- MCP 서버로 IDE 통합 지원

### 핵심 문제
- 가짜 비동기 (동기 SDK를 async로 감싼 상태) → 서버 직렬 처리
- CSP unsafe-eval + CORS 과도 허용 → 보안 제품 신뢰도 저하
- 접근성(ARIA) 완전 부재 → 0건
- 테스트 코드 0건
- DashboardView 1,476줄 God Component

---

## 2. P0 - 즉시 수정 (필수)

### P0-1. [BE] 가짜 비동기 수정
- **파일**: `backend/app/services/supabase_client.py`, `backend/app/services/claude_analyzer.py`
- **문제**: 동기 Supabase/Anthropic SDK를 `async def` 안에서 직접 호출 → 이벤트 루프 블로킹
- **해결**: 모든 동기 SDK 호출을 `asyncio.to_thread()`로 래핑
- **영향**: 동시 요청 처리 능력 대폭 개선

### P0-2. [BE] CORS 도메인 제한
- **파일**: `backend/app/main.py:110`
- **문제**: `allow_origin_regex=r"https://.*\.vercel\.app"` → 모든 vercel.app 서브도메인 허용
- **해결**: 정확한 프로덕션 도메인만 허용 (`https://trust-scanner.vercel.app` 등) + localhost dev 환경 분기

### P0-3. [BE] 글로벌 예외 핸들러 + 에러 메시지 차단
- **파일**: `backend/app/main.py`, `backend/app/api/routes/scan.py`, `repo_scan.py`
- **문제**: `str(e)` 직접 반환 → 스택트레이스/DB 정보 노출 가능
- **해결**: `@app.exception_handler(Exception)` 등록, 사용자에게는 일반 메시지만 반환

### P0-4. [FE] CSP unsafe-eval 제거
- **파일**: `next.config.js`
- **문제**: `'unsafe-inline' 'unsafe-eval'` → XSS 방어 무력화, 보안 제품 신뢰도 저하
- **해결**: Next.js nonce 기반 CSP 또는 `strictDynamic` 적용

### P0-5. [FE] API 폴링 재시도 로직 추가
- **파일**: `components/trust/scanning-view.tsx`, `lib/api.ts`
- **문제**: 네트워크 에러 1회로 스캔 전체 실패 처리
- **해결**: exponential backoff 3회 재시도, `apiFetch`에 타임아웃(15초) 추가

### P0-6. [FE] 메인 페이지 SSR 분리
- **파일**: `app/page.tsx`
- **문제**: "use client"로 전체 페이지가 CSR → 검색엔진 크롤러에 빈 HTML
- **해결**: 정적 셸을 Server Component로, 인터랙티브 부분만 Client Component로 분리

---

## 3. P1 - 단기 고도화 (1~2주)

### P1-1. [BE] AI 분석 병렬화
- **파일**: `backend/app/services/claude_analyzer.py:100-122`
- **문제**: `analyze_batch()`가 for 루프로 순차 처리
- **해결**: `asyncio.gather()` + `asyncio.Semaphore(5)` 동시 처리

### P1-2. [BE] Rate Limiter 수정
- **파일**: `backend/app/limiter.py`
- **문제**: 메모리 누수 (만료 IP 미정리) + 멀티인스턴스 무효
- **해결**: TTL dict로 교체, 장기적으로 Redis 기반 분산 rate limiting

### P1-3. [BE] stuck scan 복구 로직
- **파일**: `backend/app/main.py` (lifespan)
- **문제**: Nuclei 프로세스 크래시 시 스캔이 "processing"으로 영구 고착
- **해결**: startup 시 일정 시간 이상 processing인 스캔을 failed로 전환

### P1-4. [FE] DashboardView 분할
- **파일**: `components/trust/dashboard-view.tsx` (1,476줄)
- **해결**: ScoreCard, VulnerabilityList, FilterBar, ExportPanel, BadgeSection, BenchmarkChart로 분리

### P1-5. [FE] ARIA 접근성 추가
- **파일**: 전체 컴포넌트
- **문제**: ARIA 속성 0건
- **해결**: progressbar, tab, accordion, button 등 핵심 요소에 ARIA 추가

### P1-6. [FE] 번들 최적화
- recharts → `next/dynamic` lazy load
- 미사용 Radix UI 패키지 20개 제거 (실사용: `@radix-ui/react-slot` 1개)
- ScanningView 로그 FIFO 50개 제한
- framer-motion → LazyMotion + domAnimation

### P1-7. [FE] AbortController 기반 fetch 클린업
- **파일**: `components/trust/scanning-view.tsx`, `lib/api.ts`
- **해결**: useEffect 클린업에 AbortController 연동

### P1-8. [Growth] 동적 OG 이미지 생성
- **파일**: `app/report/[scanId]/opengraph-image.tsx` (신규)
- **해결**: Next.js ImageResponse API로 점수+등급 시각화 카드

### P1-9. [Growth] Hero 섹션 가치 제안 강화
- **파일**: `components/trust/landing-view.tsx`
- **해결**: "무료 AI 보안 스캐너" 서브헤드라인 + 총 스캔 수 카운터 + SNS 공유 버튼

---

## 4. P2 - 중기 고도화 (1개월)

### P2-1. [BE] Supabase Auth 기반 인증
- 사용자 테이블 + JWT 미들웨어 + Rate Limit 사용자 단위 전환

### P2-2. [BE] pytest 통합 테스트
- calculate_score, validate_scan_target, AI 응답 파싱 유닛 테스트
- API 엔드포인트 통합 테스트 (httpx.AsyncClient)

### P2-3. [BE] API 설계 개선
- 버전 prefix `/api/v1/`
- cursor 기반 페이지네이션
- 에러 응답 표준화 (RFC 7807)
- RESTful 리소스 명명 통일 (복수형)

### P2-4. [BE] 구조화 로깅
- `structlog` 도입, print() 제거, JSON 로깅으로 Cloud Logging 연동

### P2-5. [BE] Config 개선
- `pydantic-settings.BaseSettings` 전환
- 환경별 설정 분리

### P2-6. [FE] 색상 시스템 통일
- `#00f3ff` 하드코딩 30+ 곳 → CSS 변수 / Tailwind 커스텀 색상 통일
- oklch vs hsl 충돌 해소

### P2-7. [FE] sitemap.xml + robots.txt
- `app/sitemap.ts`, `app/robots.ts` 추가

### P2-8. [FE] 유틸 함수 정리
- landing-view.tsx 내 6개 유틸 → `lib/validators.ts`, `lib/formatters.ts`
- datetime 유틸 통합

### P2-9. [Growth] 리텐션 기능
- 주간 보안 리포트 이메일 (Resend API)
- 점수 트렌드 차트
- Scheduled Scan 완성

### P2-10. [Growth] 온보딩
- 첫 방문 3단계 가이드 투어
- 보안 용어 툴팁

---

## 5. P3 - 장기 (2~3개월)

- Cloud Tasks로 장기 작업 분리
- SSE/WebSocket 실시간 스캔 진행
- GCP Secret Manager 연동
- PWA 지원
- GitHub App 연동 (PR 자동 스캔)
- 팀 대시보드 (조직 단위)
- Redis 분산 캐시/Rate Limiting

---

## 6. DB 스키마 개선 사항

| 항목 | 상태 | 해결 |
|------|------|------|
| `vulnerabilities.template_id` 인덱스 | 미존재 | 인덱스 추가 |
| TEXT 타입 남용 (status, severity 등) | CHECK 제약조건 없음 | CHECK/ENUM 추가 |
| 사용자 테이블 | 미존재 | P2에서 Supabase Auth 연동 시 추가 |
| soft delete | 미구현 | `deleted_at` 컬럼 고려 |
| RLS 정책 명명 혼란 | trust_badges 정책명 오류 | 이름 정리 |
| repo_scans 마이그레이션 | schema.sql 미반영 가능 | 확인 및 정리 |

---

## 7. 파일별 주요 수정 대상

### Backend
| 파일 | 수정 사항 | 우선순위 |
|------|-----------|----------|
| `services/supabase_client.py` | asyncio.to_thread() 래핑 | P0 |
| `services/claude_analyzer.py` | asyncio.to_thread() + gather 병렬화 | P0/P1 |
| `main.py` | CORS 제한, 글로벌 예외 핸들러, stuck scan 복구 | P0 |
| `api/routes/scan.py` | str(e) 제거, 에러 메시지 표준화 | P0 |
| `api/routes/repo_scan.py` | str(e) 제거, 에러 메시지 표준화 | P0 |
| `limiter.py` | TTL dict, 메모리 누수 수정 | P1 |
| `config.py` | Pydantic BaseSettings 전환 | P1 |
| `services/scheduler.py` | DB lock으로 중복 실행 방지 | P1 |

### Frontend
| 파일 | 수정 사항 | 우선순위 |
|------|-----------|----------|
| `next.config.js` | CSP unsafe-eval 제거 | P0 |
| `app/page.tsx` | SSR 분리 (use client 제거) | P0 |
| `lib/api.ts` | 재시도 로직, AbortController, 타임아웃 | P0/P1 |
| `components/trust/scanning-view.tsx` | 폴링 재시도, 로그 FIFO 제한 | P0/P1 |
| `components/trust/dashboard-view.tsx` | 5+ 컴포넌트 분할, ARIA | P1 |
| `components/trust/landing-view.tsx` | 유틸 분리, Hero 강화 | P1 |
| `package.json` | 미사용 Radix 패키지 제거, name 변경 | P1 |
| `app/layout.tsx` | lang="ko", generator 메타태그 수정 | P1 |
