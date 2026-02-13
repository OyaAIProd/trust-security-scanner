# Trust 서비스 인수인계 문서

> **작성일**: 2026-02-13 (P1+P2 완료 반영)
> **작성자**: 보안 매니저 (10년차) + Claude Agent Team
> **대상**: 후임 PM + Claude Agent Team
> **목적**: 남은 P3 작업을 Claude 팀으로 병렬 진행할 수 있도록 인수인계

---

## 1. 프로젝트 개요

**Trust**는 인디 개발자("바이브 코더")를 위한 AI 네이티브 보안 스캐너입니다.

**핵심 플로우**: URL 입력 → Nuclei 스캔 → AI 분석 → 대시보드 → 수정 코드 제공

### 기술 스택

| 레이어 | 기술 | 배포 |
|--------|------|------|
| Frontend | Next.js 16, React 19, TailwindCSS 4, Framer Motion | Vercel |
| Backend | FastAPI (Python 3.11), Nuclei v3.3.7 | Google Cloud Run (asia-northeast3, 4GB RAM) |
| MCP Server | FastMCP, Streamable HTTP | Google Cloud Run (256MB RAM) |
| DB | Supabase (PostgreSQL) | Supabase Cloud |
| AI | Anthropic Claude Sonnet 4 | API |

### 디렉토리 구조 (핵심만)

```
/
├── app/                          # Next.js App Router
│   ├── page.tsx                 # 메인 SPA (4개 뷰 상태머신)
│   ├── report/[scanId]/         # 공유 가능한 리포트 페이지 (NEW)
│   │   ├── page.tsx             # Server component (OG 메타태그)
│   │   └── report-client.tsx    # Client component (데이터 fetch)
│   └── globals.css              # 사이버 미니멀리즘 테마
├── components/trust/
│   ├── landing-view.tsx         # 랜딩 + URL 입력 + 최근 스캔 히스토리
│   ├── scanning-view.tsx        # 실시간 스캔 진행률
│   ├── dashboard-view.tsx       # 결과 대시보드 + 필터/검색 + Share
│   └── mcp-view.tsx             # MCP 설정 가이드
├── lib/
│   ├── api.ts                   # 백엔드 API 클라이언트
│   └── types.ts                 # TypeScript 타입 정의
├── backend/
│   ├── app/main.py              # FastAPI 앱 + CORS + Rate Limiting
│   ├── app/limiter.py           # 커스텀 Starlette 미들웨어 Rate Limiter (NEW)
│   ├── app/config.py            # 환경변수 설정
│   ├── app/api/routes/
│   │   ├── scan.py              # POST /api/scan, GET /api/scan/{id}, GET /api/scans/recent
│   │   ├── analyze.py           # POST /api/analyze (Claude AI)
│   │   └── badge.py             # Trust Badge 생성
│   ├── app/services/
│   │   ├── nuclei_scanner.py    # Nuclei 비동기 래퍼 + 점수 계산
│   │   ├── claude_analyzer.py   # Claude API + 캐싱
│   │   └── supabase_client.py   # DB CRUD
│   └── app/models/schemas.py    # Pydantic 모델
├── mcp-server/
│   └── server.py                # MCP 5개 도구 (scan_and_wait 등)
├── supabase/
│   └── schema.sql               # 4개 테이블 DDL
└── .github/workflows/
    ├── deploy-backend.yml       # Backend → Cloud Run CI/CD
    └── deploy-mcp.yml           # MCP → Cloud Run CI/CD
```

---

## 2. 이번 스프린트에서 완료한 작업

### P0 보안 수정 (Critical)

| 작업 | 파일 | 내용 |
|------|------|------|
| SSRF 차단 | `backend/app/api/routes/scan.py:34-84` | `validate_scan_target()` - 내부 IP, 메타데이터 URL, DNS rebinding 차단 |
| Rate Limiting | `backend/app/limiter.py`, `main.py:74-75` | 커스텀 Starlette 미들웨어 - scan 5/min, analyze 10/min, default 60/min |
| CORS 수정 | `backend/app/main.py:82-92` | `"*"` 제거, `allow_origin_regex`로 vercel.app만 허용 |
| diagnose 보호 | `backend/app/api/routes/scan.py:325-349` | production에서 `X-Admin-Secret` 헤더 필수 |

### P0 핫픽스 (프로덕션 장애 대응)

| 작업 | 커밋 | 내용 |
|------|------|------|
| slowapi 제거 | `5479152` | slowapi==0.1.9가 Cloud Run의 Starlette 버전과 충돌하여 POST /api/scan, POST /api/analyze 500 에러 발생. `@limiter.limit()` 데코레이터 방식 → `BaseHTTPMiddleware` 기반 커스텀 미들웨어로 전면 교체. 엔드포인트 시그니처 변경 불필요 |

**원인**: slowapi의 `@limiter.limit()` 데코레이터가 FastAPI 엔드포인트에 `Request` 파라미터를 강제로 주입하는 방식이 Cloud Run의 Python 3.11 slim + FastAPI/Starlette 조합에서 호환되지 않음. 로컬 환경에서는 정상 동작하여 사전 감지 실패.

**교훈**: 새 Python 의존성 추가 시 `docker build` + 로컬 Docker 테스트 필수. 특히 ASGI 미들웨어/데코레이터 라이브러리는 Starlette 버전 민감.

### P1 기능 개선

| 작업 | 파일 | 내용 |
|------|------|------|
| URL 유효성 검증 | `components/trust/landing-view.tsx:13-58` | `validateUrl()` - 프론트에서 1차 필터링 |
| CSP 헤더 | `next.config.js:42-52` | Content-Security-Policy 추가 |
| 취약점 필터 | `components/trust/dashboard-view.tsx` | severity 필터 버튼 + 이름 검색 |
| 리포트 페이지 | `app/report/[scanId]/` | 공유 URL + OG 메타태그 + DashboardView 재활용 |
| Share 버튼 | `components/trust/dashboard-view.tsx` | 클립보드 복사 + "Copied!" 피드백 |

### P2 유저 기능

| 작업 | 파일 | 내용 |
|------|------|------|
| Recent Scans API | `backend/app/api/routes/scan.py:154-179` | `GET /api/scans/recent?limit=20` |
| 스캔 히스토리 UI | `components/trust/landing-view.tsx:329-438` | All/My Scans 탭 + 카드 그리드 |
| localStorage | `components/trust/landing-view.tsx:60-83` | `saveScanToHistory()`, `getMyScanIds()` |

### P1 보안 강화 (Claude Agent Team 완료 - `a93f5c2`)

| 작업 | 파일 | 내용 |
|------|------|------|
| Supabase RLS 활성화 | `supabase/schema.sql:77-94`, Supabase 프로덕션 | 4개 테이블 RLS ON. scans/vulnerabilities/trust_badges: anon SELECT 허용. ai_cache: 정책 없음 (anon 완전 차단) |

### P2 기능 개선 (Claude Agent Team 완료 - `a93f5c2`)

| 작업 | 파일 | 내용 |
|------|------|------|
| Mark as Fixed 영속화 | DB + 백엔드 + 프론트 풀스택 | `is_fixed` 컬럼 추가, `PATCH /api/vulnerability/{id}/fix`, `mark_vulnerability_fixed()`, 프론트 optimistic update + rollback |
| ai_cache TTL 만료 | `supabase_client.py`, `main.py` | `cleanup_expired_cache(days=30)` + lifespan startup 자동 정리 |
| 스캔 출력 파일 정리 | `nuclei_scanner.py` | `finally` 블록에서 `output_file.unlink(missing_ok=True)` |

**Mark as Fixed 상세 변경 파일**:
- `supabase/schema.sql` — `is_fixed BOOLEAN DEFAULT FALSE` 컬럼
- `backend/app/models/schemas.py` — `VulnerabilityBase.is_fixed`
- `backend/app/services/supabase_client.py` — `mark_vulnerability_fixed()`
- `backend/app/api/routes/scan.py` — `PATCH /api/vulnerability/{vuln_id}/fix` + 응답에 `is_fixed` 포함
- `lib/types.ts` — `NucleiVulnerability.is_fixed`
- `lib/api.ts` — `markAsFixed()`
- `components/trust/dashboard-view.tsx` — optimistic update + API 연동

---

## 3. 남은 작업 목록 (P3 4개)

> P0~P2 전부 완료. 아래 P3 작업만 남았습니다.
> 후임 PM은 이 섹션을 읽고 섹션 4의 가이드대로 Claude 팀을 구성하면 됩니다.

### P3-1. 경쟁/비교 벤치마크

**난이도**: 낮음 | **에이전트**: backend 1 + frontend 1 | **의존성**: 없음 (바로 시작 가능)

대시보드 Score 옆에 "You're in the top 15% of scanned sites" 같은 비교 통계 표시.

**백엔드 할 일**:
1. `backend/app/api/routes/scan.py`에 `GET /api/stats/benchmark` 엔드포인트 추가
2. `backend/app/services/supabase_client.py`에 통계 쿼리 추가 (scans 테이블에서 score 평균, 중앙값, 분포)
3. `backend/app/models/schemas.py`에 응답 스키마 추가

**프론트 할 일**:
1. `lib/api.ts`에 `getBenchmark()` 함수 추가
2. `components/trust/dashboard-view.tsx`의 Score 섹션에 벤치마크 표시
3. 히스토그램 차트 추가 (Recharts - 이미 `package.json`에 설치됨)

---

### P3-2. PDF/CSV 리포트 내보내기

**난이도**: 중간 | **에이전트**: backend 1 + frontend 1 | **의존성**: 없음 (바로 시작 가능)

대시보드에서 스캔 결과를 PDF/CSV 파일로 다운로드.

**백엔드 할 일**:
1. `backend/app/api/routes/scan.py`에 `GET /api/scan/{id}/export?format=pdf|csv` 엔드포인트 추가
2. CSV: 표준 컬럼 (name, severity, description, fix_steps, matched_at, is_fixed)
3. PDF: 브랜딩 포함 보고서 (`reportlab` 또는 `WeasyPrint` 사용)
   - **주의**: 새 Python 패키지 추가 시 Cloud Run(Python 3.11 slim) 호환성 반드시 검증. `docker build`로 로컬 테스트 필수 (slowapi 사고 전례 있음)
4. AI 분석 결과(`ai_analyzed=true`)가 있으면 포함, 없으면 기본 정보만

**프론트 할 일**:
1. `lib/api.ts`에 `exportReport(scanId, format)` 함수 추가
2. `components/trust/dashboard-view.tsx` 헤더에 "Export" 드롭다운 (PDF / CSV)
3. 다운로드 트리거 (blob → URL.createObjectURL → anchor click)

---

### P3-3. CI/CD 보안 스캔 Action (유저용 GitHub Action)

**난이도**: 중간 | **에이전트**: backend 1 + frontend 1 | **의존성**: 없음 (바로 시작 가능)

> **참고**: 이것은 우리 서비스 배포 CI/CD가 아님 (그건 `.github/workflows/deploy-*.yml`에 이미 완료).
> Trust **유저**가 자기 레포에 붙여서 PR 배포 후 자동 보안 스캔을 돌리는 **제품 기능**.

**할 일**:
1. 재사용 가능한 GitHub Action YAML 템플릿 작성
   ```yaml
   # 유저가 자기 레포에 복사해서 쓰는 예시
   - uses: trust-security/scan-action@v1
     with:
       url: ${{ env.DEPLOY_URL }}
       mode: quick
       fail-on-critical: true
   ```
2. Action 내부: Trust API (`POST /api/scan` → polling → 결과 가져오기) 호출 → PR 코멘트에 보고서 작성
3. Critical/High 발견 시 GitHub check를 fail로 마킹
4. `components/trust/mcp-view.tsx`에 "GitHub Action" 탭 추가 (YAML 복사 버튼)

---

### P3-4. 정기 스캔 + 알림

**난이도**: 높음 | **에이전트**: backend 2 + frontend 1 | **의존성**: 순차 진행 필요

유저 리텐션의 핵심 기능. "한번 쓰고 끝"이 아닌 지속 사용 유도.

**단계별 할 일** (순서대로):

**Step 1 - DB 스키마** (Supabase MCP 사용):
- `scheduled_scans` 테이블 생성: `id, target_url, cron_expression, notification_email, slack_webhook_url, last_run_at, next_run_at, enabled, created_at`
- RLS 정책 추가 (기존 패턴 참고: anon 읽기, service_role 쓰기)

**Step 2 - 백엔드 API**:
- `POST /api/scheduled-scans` — 스케줄 등록
- `GET /api/scheduled-scans` — 내 스케줄 목록
- `DELETE /api/scheduled-scans/{id}` — 스케줄 삭제
- `supabase_client.py`에 CRUD 메서드 추가

**Step 3 - 스케줄러**:
- Cloud Scheduler (GCP) 또는 Supabase Edge Function cron
- 매시간 체크 → due된 스캔 실행 → 완료 시 알림

**Step 4 - 알림 연동**:
- 이메일: SendGrid 또는 Resend API
- Slack: Incoming Webhook
- 알림 내용: 새 취약점 발견 시 요약 + 리포트 링크 (`/report/{scanId}`)

**Step 5 - 프론트 UI**:
- 대시보드에 "Schedule Recurring Scan" 버튼
- 이메일/Slack webhook URL 입력 폼
- 스케줄 관리 UI (리스트 + 삭제)

---

## 4. Claude Agent Team 구성 가이드

> 후임 PM은 아래 구성대로 팀을 만들고 작업을 할당하면 됩니다.

### 추천 팀 구성

```
PM (team-lead)
├── backend-agent      # FastAPI + Supabase 작업
└── frontend-agent     # Next.js + React 컴포넌트 작업
```

### 실행 방법 (Claude Code에서 그대로 복사 가능)

```
이 프로젝트의 HANDOVER.md를 읽고 남은 P3 작업을 팀으로 병렬 진행해줘.
```

### 병렬 작업 그룹

**동시 진행 가능 (의존성 없음)**:
- [backend-agent] P3-1: 벤치마크 API (`GET /api/stats/benchmark`)
- [backend-agent] P3-2: PDF/CSV 내보내기 API (`GET /api/scan/{id}/export`)
- [frontend-agent] P3-1: 벤치마크 UI (Recharts 히스토그램)
- [frontend-agent] P3-2: Export 드롭다운 UI
- [backend-agent] P3-3: GitHub Action YAML 템플릿
- [frontend-agent] P3-3: MCP 뷰에 GitHub Action 탭

**순차 진행 필요 (P3-4)**:
- Step 1: DB 스키마 → Step 2: 백엔드 API → Step 3: 스케줄러 → Step 4: 알림 → Step 5: 프론트 UI

### 주의사항

1. **CORS**: 프로덕션 도메인 추가 시 `backend/app/main.py:80-88`의 `allow_origins` 또는 `allow_origin_regex` 수정 필요
2. **Rate Limit**: 새 엔드포인트에 rate limit 추가 시 `backend/app/limiter.py`의 `RATE_LIMITS` 딕셔너리에 `"METHOD /path": (max_requests, window_seconds)` 추가. 데코레이터 방식 아님 (미들웨어 방식)
3. **Supabase**: 백엔드는 `SUPABASE_SERVICE_ROLE_KEY` (서버사이드), 프론트는 `NEXT_PUBLIC_SUPABASE_ANON_KEY` (읽기만)
4. **배포**: `main` 브랜치 push 시 GitHub Actions가 자동 배포 트리거
5. **Nuclei 메모리**: Cloud Run 4GB 제한. 새 스캔 모드 추가 시 메모리 사용량 주의
6. **AI 비용**: Claude Sonnet 4 사용 중. analyze 호출당 ~$0.01. ai_cache가 80%+ 중복 방지 중
7. **테마**: 사이버 미니멀리즘 다크 테마. 새 UI 추가 시 `glass`, `neon-glow`, `neon-text` 클래스 활용. 기본 색상 `#00f3ff`
8. **의존성 주의**: 새 Python 패키지 추가 시 Cloud Run(Python 3.11 slim) 환경에서 호환성 반드시 검증. slowapi가 Cloud Run에서 500 에러를 발생시킨 전례가 있음 (Starlette 버전 불일치). 로컬에서 동작해도 프로덕션에서 실패할 수 있음
9. **Rate Limiter 구조**: `backend/app/limiter.py`는 인메모리 딕셔너리 기반. Cloud Run 인스턴스별 독립 카운트이므로 분산 환경에서는 Redis 등으로 교체 필요

---

## 5. 환경 설정

### 로컬 개발

```bash
# Frontend
npm install
npm run dev  # http://localhost:3000

# Backend (Docker)
cd backend
docker build -t trust-backend .
docker run -p 8080:8080 --env-file .env trust-backend

# 또는 직접 실행
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8080
```

### 환경변수

```bash
# Frontend (.env.local)
NEXT_PUBLIC_API_URL=https://trust-backend-knnd76vaqq-du.a.run.app
NEXT_PUBLIC_SUPABASE_URL=https://sdqhirgvqplcdjmgbjxj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...

# Backend (Cloud Run 환경변수)
SUPABASE_URL=https://sdqhirgvqplcdjmgbjxj.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
CLAUDE_API_KEY=sk-ant-api03-...
ENVIRONMENT=production
ADMIN_SECRET=<설정 필요>  # NEW: diagnose 엔드포인트 보호용
```

### 테스트 URL

- `http://testphp.vulnweb.com` - 의도적으로 취약한 PHP 앱
- `https://juice-shop.herokuapp.com` - OWASP Juice Shop

---

## 6. 롤백 정보

```bash
# 핫픽스 전 상태로 롤백 (slowapi 버전 - 프로덕션 500 에러 발생)
git revert 5479152

# 보안 강화 전 상태로 롤백
git revert 1fb9739

# 보안 수정 전 원본
git checkout 7d80216   # 스냅샷 커밋
git checkout aa1da08   # 원본 마지막 커밋
```

### 커밋 히스토리

```
a93f5c2  feat: P1+P2 보안 강화 및 기능 개선 일괄 적용  ← 현재 (RLS + Mark as Fixed + TTL + 파일 정리)
5479152  fix: slowapi 제거 → 커스텀 미들웨어 rate limiter로 교체
1fb9739  feat: 보안 강화 + 기능 개선 (P0/P1/P2 일괄 적용)
7d80216  chore: 보안 매니저 리뷰 전 현재 상태 스냅샷
aa1da08  feat: MCP 도구 설명 대폭 강화
a6f5824  feat: MCP 서버 고도화 - AI 분석 결과 포함
b1857d0  해커톤 기간 최종 안정 버전
```

---

## 7. Supabase 프로젝트 정보

- **Project ID**: `sdqhirgvqplcdjmgbjxj`
- **테이블 4개**: `scans` (185건), `vulnerabilities` (1650건), `ai_cache` (16건), `trust_badges` (4건)
- **RLS**: 활성화 완료 (scans/vulnerabilities/trust_badges: anon SELECT, ai_cache: anon 차단)
- **MCP 설정**: `.mcp.json`에 Supabase MCP 서버 설정 있음
- **추가 컬럼**: `vulnerabilities.is_fixed` (BOOLEAN DEFAULT FALSE) 마이그레이션 적용 완료

---

## 8. 진행 상황 요약

| 우선순위 | 작업 | 상태 | 커밋 |
|----------|------|------|------|
| P0 | SSRF 차단, Rate Limiting, CORS, diagnose 보호 | 완료 | `1fb9739` |
| P0 | slowapi 핫픽스 | 완료 | `5479152` |
| **P1** | **Supabase RLS 활성화** | **완료** | **`a93f5c2`** |
| **P2** | **Mark as Fixed DB 영속화** | **완료** | **`a93f5c2`** |
| **P2** | **ai_cache TTL 만료 정책** | **완료** | **`a93f5c2`** |
| **P2** | **스캔 출력 파일 정리** | **완료** | **`a93f5c2`** |
| P3 | 정기 스캔 + 알림 | 미착수 | — |
| P3 | CI/CD GitHub Action | 미착수 | — |
| P3 | PDF/CSV 내보내기 | 미착수 | — |
| P3 | 경쟁/비교 벤치마크 | 미착수 | — |

---

> **인수인계 완료**. P0~P2 전부 완료, P3 4개 작업만 잔여. 이 문서와 코드베이스만으로 후임 PM이 Claude 에이전트 팀을 구성하여 남은 작업을 독립적으로 진행할 수 있습니다.
>
> **최종 수정**: 2026-02-13 P1+P2 완료 반영. Supabase RLS 프로덕션 적용 확인 완료.

