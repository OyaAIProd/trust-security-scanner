# Trust 서비스 인수인계 문서

> **작성일**: 2026-02-13 (핫픽스 반영)
> **작성자**: 보안 매니저 (10년차)
> **대상**: 후임 PM + Claude Agent Team
> **목적**: 남은 P1~P3 작업을 Claude 팀으로 병렬 진행할 수 있도록 인수인계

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

---

## 3. 남은 작업 목록

### P1 - Supabase RLS 활성화

**난이도**: 중간 | **예상 소요**: 에이전트 1개, 30분

현재 `supabase/schema.sql:76-86`에서 RLS가 전부 주석 처리됨.
프론트엔드에 `NEXT_PUBLIC_SUPABASE_ANON_KEY`가 노출되어 있어 직접 DB 접근 가능.

**할 일**:
1. Supabase MCP 또는 SQL Editor에서 RLS 활성화
2. 정책 설계:
   - `scans`: 누구나 읽기 가능, service_role만 쓰기
   - `vulnerabilities`: 누구나 읽기 (scan_id 기반), service_role만 쓰기
   - `ai_cache`: service_role만 접근
   - `trust_badges`: 누구나 읽기, service_role만 쓰기
3. 백엔드는 이미 `SUPABASE_SERVICE_ROLE_KEY`를 사용하므로 영향 없음
4. 프론트엔드의 anon key로는 읽기만 가능하도록 제한

**관련 파일**: `supabase/schema.sql`, Supabase Dashboard

---

### P2 - "Mark as Fixed" DB 영속화

**난이도**: 낮음 | **예상 소요**: 에이전트 1개, 20분

현재 대시보드에서 "Mark as Fixed" 클릭 시 로컬 state만 변경, 새로고침 시 초기화.

**할 일**:
1. `vulnerabilities` 테이블에 `is_fixed BOOLEAN DEFAULT FALSE` 컬럼 추가 (migration)
2. 백엔드: `PATCH /api/vulnerability/{id}/fix` 엔드포인트 추가
3. `supabase_client.py`에 `mark_vulnerability_fixed(id)` 메서드 추가
4. 프론트: `dashboard-view.tsx`의 "Mark as Fixed" 핸들러에서 API 호출
5. `lib/api.ts`에 `markAsFixed(vulnId)` 함수 추가

---

### P2 - ai_cache TTL 및 만료 정책

**난이도**: 낮음 | **예상 소요**: 에이전트 1개, 15분

`ai_cache` 테이블에 데이터가 무한히 쌓임. `last_used_at` 인덱스는 있지만 cleanup 없음.

**할 일**:
1. 백엔드 lifespan startup에 cleanup 로직 추가 (`main.py`)
2. `last_used_at`이 30일 이상 된 캐시 삭제
3. `supabase_client.py`에 `cleanup_expired_cache(days=30)` 메서드 추가
4. 또는 Supabase에 pg_cron 확장으로 주기적 정리

---

### P2 - 스캔 출력 파일 정리

**난이도**: 낮음 | **예상 소요**: 에이전트 1개, 10분

`nuclei_scanner.py`에서 `/tmp/scan_outputs/`에 JSONL 파일 생성 후 미삭제.

**할 일**:
1. `nuclei_scanner.py`의 `run_scan()` 메서드 끝에 `output_file.unlink(missing_ok=True)` 추가
2. 또는 `finally` 블록에서 삭제하여 에러 시에도 정리

---

### P3 - 정기 스캔 + 알림

**난이도**: 높음 | **예상 소요**: 에이전트 2-3개, 2시간+

유저 리텐션의 핵심 기능. "한번 쓰고 끝"이 아닌 지속 사용 유도.

**할 일**:
1. **DB 스키마 확장**:
   - `scheduled_scans` 테이블: `id, target_url, cron_expression, notification_email, last_run_at, next_run_at, enabled`
2. **백엔드 스케줄러**:
   - Cloud Scheduler (GCP) 또는 Supabase Edge Function cron
   - 매시간 체크 → due된 스캔 실행 → 완료 시 알림
3. **알림 채널**:
   - 이메일: SendGrid 또는 Resend API
   - Slack: Incoming Webhook
   - 알림 내용: 새 취약점 발견 시 요약 + 리포트 링크
4. **프론트엔드**:
   - 대시보드에 "Schedule Recurring Scan" 버튼
   - 이메일/Slack webhook URL 입력 폼
   - 스케줄 관리 UI

---

### P3 - CI/CD 파이프라인 연동 (GitHub Action)

**난이도**: 중간 | **예상 소요**: 에이전트 1-2개, 1시간

**할 일**:
1. GitHub Marketplace용 Action YAML 작성
   ```yaml
   # .github/workflows/trust-scan.yml
   - uses: trust-security/scan-action@v1
     with:
       url: ${{ env.DEPLOY_URL }}
       mode: quick
       fail-on-critical: true
   ```
2. Action이 Trust API 호출 → 결과 대기 → PR 코멘트에 보고서 작성
3. Critical/High 발견 시 check를 fail로 마킹
4. 프론트 MCP 뷰에 GitHub Action 탭 추가 (YAML 복사 버튼)

---

### P3 - PDF/CSV 리포트 내보내기

**난이도**: 중간 | **예상 소요**: 에이전트 1개, 1시간

**할 일**:
1. **백엔드**: `GET /api/scan/{id}/export?format=pdf|csv`
   - CSV: 표준 컬럼 (name, severity, description, fix_steps, matched_at)
   - PDF: 브랜딩 포함 보고서 (reportlab 또는 WeasyPrint)
2. **프론트**: 대시보드 헤더에 "Export" 드롭다운 (PDF / CSV)
3. AI 분석 결과가 있으면 포함, 없으면 기본 정보만

---

### P3 - 경쟁/비교 벤치마크

**난이도**: 낮음 | **예상 소요**: 에이전트 1개, 30분

**할 일**:
1. 백엔드: `GET /api/stats/benchmark` - 전체 스캔 점수 통계 (평균, 중앙값, 분포)
2. `supabase_client.py`에 통계 쿼리 추가
3. 대시보드 Score 섹션에 "You're in the top 15% of scanned sites" 표시
4. 히스토그램 차트 (Recharts - 이미 설치됨)

---

## 4. Claude Agent Team 구성 가이드

### 추천 팀 구성

```
PM (team-lead)
├── backend-agent      # FastAPI + Supabase 작업
├── frontend-agent     # Next.js + React 컴포넌트 작업
└── infra-agent        # Supabase RLS + Cloud Run 배포 설정
```

### 팀 생성 방법

```
# 1. 팀 생성
TeamCreate: team_name="trust-improvement", description="Trust P1-P3 작업"

# 2. 작업 생성 (TaskCreate로 각 항목 등록)

# 3. 에이전트 스폰 (Task tool로 병렬 실행)
Task(subagent_type="general-purpose", name="backend-agent", team_name="trust-improvement")
Task(subagent_type="general-purpose", name="frontend-agent", team_name="trust-improvement")
Task(subagent_type="general-purpose", name="infra-agent", team_name="trust-improvement")
```

### 병렬 작업 그룹

**동시 진행 가능 (의존성 없음)**:
- [backend-agent] P2: Mark as Fixed 영속화
- [backend-agent] P2: ai_cache TTL
- [backend-agent] P2: 스캔 출력 파일 정리
- [infra-agent] P1: Supabase RLS 활성화
- [frontend-agent] P3: 벤치마크 UI (백엔드 API 완성 후)

**순차 진행 필요**:
- P3 정기 스캔: DB 스키마 → 백엔드 스케줄러 → 알림 연동 → 프론트 UI
- P3 PDF 내보내기: 백엔드 API → 프론트 Export 버튼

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
5479152  fix: slowapi 제거 → 커스텀 미들웨어 rate limiter로 교체  ← 현재 (핫픽스)
1fb9739  feat: 보안 강화 + 기능 개선 (P0/P1/P2 일괄 적용)
7d80216  chore: 보안 매니저 리뷰 전 현재 상태 스냅샷
aa1da08  feat: MCP 도구 설명 대폭 강화
a6f5824  feat: MCP 서버 고도화 - AI 분석 결과 포함
b1857d0  해커톤 기간 최종 안정 버전
```

---

## 7. Supabase 프로젝트 정보

- **Project ID**: `sdqhirgvqplcdjmgbjxj`
- **테이블 4개**: `scans`, `vulnerabilities`, `ai_cache`, `trust_badges`
- **RLS**: 현재 비활성화 (P1 작업 대상)
- **MCP 설정**: `.mcp.json`에 Supabase MCP 서버 설정 있음

---

> **인수인계 완료**. 이 문서와 코드베이스만으로 후임 PM이 Claude 에이전트 팀을 구성하여 남은 작업을 독립적으로 진행할 수 있습니다.
>
> **최종 수정**: 2026-02-13 slowapi 핫픽스 반영. 프로덕션 정상 동작 확인 완료.
