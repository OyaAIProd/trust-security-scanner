# Auto-Fix 기능 구현 로드맵

> **목적**: 바이브코더가 보안 취약점을 원클릭으로 수정할 수 있도록 하는 Pro 기능
> **작성일**: 2026-02-24
> **대상 고객**: Cursor, Windsurf, Claude Code 등 AI 코딩 도구 사용자

---

## 현재 상태 요약

### 이미 있는 것
- AI 분석이 취약점별로 `before_code`, `after_code`, `fix_steps`, `file_path`, `line_number` 생성
- MCP 서버로 IDE(Cursor/Claude Code)에서 스캔 실행 가능
- 프론트엔드 보고서 페이지에서 취약점 상세 조회 가능
- CSV/PDF export 기능 (Pro)

### 없는 것
- 코드를 실제로 수정하는 기능 (현재 "Mark as Fixed"는 DB 상태만 변경)
- GitHub PR 생성 기능
- AI 프롬프트 생성/복사 기능
- MCP를 통한 수정 적용 기능

---

## Phase 1: "Fix with AI" 프롬프트 생성 (우선순위: 높음)

### 개요
스캔 결과를 기반으로, 사용자가 자신의 AI 코딩 도구(Cursor, Claude Code 등)에 바로 붙여넣을 수 있는 최적화된 프롬프트를 생성하는 기능.

### 왜 1순위인가
- 구현 비용 낮음 (프론트엔드 + 백엔드 API 1개)
- 바이브코더의 기존 워크플로우(AI에 붙여넣기)에 자연스럽게 통합
- Pro 전환 유도 명확 ("무료는 2개까지, 전체 Fix 프롬프트는 Pro")

### UX 플로우
```
보고서 페이지 → "Fix All with AI" 버튼 클릭 (Pro)
  → 모달에서 옵션 선택:
    - 전체 취약점 / Critical+High만 / 특정 선택
    - 출력 형식: Clipboard Copy / Download .md
  → 구조화된 프롬프트가 클립보드에 복사됨
  → 사용자가 Cursor/Claude Code에 붙여넣기
```

### 프롬프트 출력 포맷 (예시)
```markdown
# Security Vulnerability Fix Request

## Repository: OWASP/NodeGoat (branch: master)
## Scan Result: 1/100 (Grade F) - 34 vulnerabilities detected

Please fix the following security vulnerabilities in order of severity.
For each fix, modify the file at the specified path and line number.

---

### 1. [CRITICAL] Identified a Private Key
- **File**: `artifacts/cert/server.key:1`
- **Type**: Secret
- **What's wrong**: A private cryptographic key has been exposed...
- **Recommended Fix**:
```
# Private key should not be in source code
# Instead, reference it from secure storage:
SSL_PRIVATE_KEY_PATH=/etc/ssl/private/server.key
```
- **Steps**:
  1. Remove the private key file from the repository
  2. Generate a new private key
  3. Store it outside the repository
  ...

---

### 2. [HIGH] Code String Concat (CWE-95)
- **File**: `app/routes/contributions.js:32`
- **Type**: SAST
- **Detected Code**:
```javascript
>>> 32:         const preTax = eval(req.body.preTax);
```
- **Fixed Code**:
```javascript
const preTax = Number(req.body.preTax);
```
- **Steps**:
  1. Replace eval() with Number() or parseInt()
  2. Add input validation
  ...

(... 나머지 취약점들 ...)
```

### 구현 상세

#### Agent 1: Backend API

**파일**: `backend/app/api/routes/repo_scan.py`

새 엔드포인트 추가:
```
GET /api/repo-scan/{scan_id}/fix-prompt?severity=critical,high&format=markdown
```

**로직**:
1. `scan_id`로 scan + vulnerabilities 조회 (`supabase.get_repo_scan()`, `supabase.get_repo_vulnerabilities_by_scan()`)
2. severity 필터 적용 (query param)
3. 취약점들을 severity 순으로 정렬
4. 각 취약점에서 추출:
   - `file_path`, `line_number` (위치)
   - `code_snippet` (감지된 코드)
   - `before_code`, `after_code` (AI 분석된 경우)
   - `fix_steps` (수정 단계)
   - `vuln_type` (secret/sast/sca 구분)
   - SCA인 경우: `package_name`, `installed_version`, `fixed_version`
5. 마크다운 프롬프트 포맷으로 조합
6. Response: `{ prompt: string, vuln_count: number, estimated_changes: number }`

**참고할 기존 코드**:
- `backend/app/api/routes/scan.py` line 268-302: export 엔드포인트 패턴 참고
- `backend/app/api/routes/repo_scan.py` line 187-279: scan 결과 조회 패턴 참고
- `mcp-server/server.py` line 344-444: `_format_repo_scan_result()` 포맷팅 로직 참고

**URL Scan용도 동일하게 추가**:
```
GET /api/scan/{scan_id}/fix-prompt?severity=critical,high&format=markdown
```
- URL scan의 경우 `matched_at` 대신 `template_id` 기반
- `before_code`, `after_code` 사용 (URL scan vulnerabilities 테이블에 이미 있음)

#### Agent 2: Frontend UI

**파일**: `components/trust/dashboard/dashboard-view.tsx`

1. "Fix with AI" 버튼 추가 (Export 버튼 옆)
   - 위치: line ~345 부근, export 버튼 근처
   - Pro 게이팅: `subscription.plan !== "pro"` 체크 (기존 export와 동일 패턴)
   - 무료 유저: Critical/High 취약점 2개까지만 프롬프트 포함

2. 모달 컴포넌트 생성: `components/trust/dashboard/FixPromptModal.tsx`
   - severity 필터 선택 (Critical, High, Medium, Low 체크박스)
   - "Copy to Clipboard" 버튼 → `navigator.clipboard.writeText(prompt)`
   - "Download as .md" 버튼 → Blob download
   - 프롬프트 미리보기 (scrollable textarea, read-only)

3. API 호출 함수 추가: `lib/api.ts`
   ```typescript
   export async function getFixPrompt(
     scanId: string,
     options: { severity?: string[]; isRepo?: boolean }
   ): Promise<{ prompt: string; vuln_count: number }> {
     const endpoint = options.isRepo
       ? `/api/repo-scan/${scanId}/fix-prompt`
       : `/api/scan/${scanId}/fix-prompt`;
     // ...
   }
   ```

**Pro 게이팅 참고**:
- `dashboard-view.tsx` line 346: 기존 export 게이팅 패턴
- `dashboard-view.tsx` line 104: `FREE_ANALYSIS_LIMIT = 2`
- `dashboard-view.tsx` line 769: UpgradeModal 사용법

**디자인 참고**:
- 기존 Export 모달 스타일과 통일
- `components/ui/` 에 있는 Button, Dialog 등 사용
- 색상: neon-cyan 계열 (서비스 주 색상)

---

## Phase 2: GitHub PR Auto-Fix (우선순위: 중간)

### 개요
스캔 결과의 수정사항을 GitHub PR로 자동 생성. SCA(의존성 업데이트)부터 시작, SAST로 확장.

### UX 플로우
```
보고서 페이지 → "Create Fix PR" 버튼 (Pro)
  → GitHub OAuth 연동 (최초 1회)
  → 수정할 취약점 선택
  → "trust-security/fix-{scan_id}" 브랜치 생성
  → 파일별 수정 커밋
  → PR 생성 (취약점 목록 + 수정 내역 설명)
```

### 구현 상세

#### 2-1: GitHub OAuth 연동

**새 파일**: `backend/app/services/github_service.py`

```python
class GitHubService:
    async def create_branch(self, repo, base_branch, new_branch)
    async def update_file(self, repo, path, content, message, branch)
    async def create_pull_request(self, repo, title, body, head, base)
```

**설정 추가** (`backend/app/config.py`):
```python
github_app_client_id: str        # GitHub OAuth App
github_app_client_secret: str
```

**DB 추가** (`supabase/schema.sql`):
```sql
CREATE TABLE github_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  github_access_token TEXT NOT NULL,  -- encrypted
  github_username TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### 2-2: PR 생성 로직

**새 엔드포인트**: `POST /api/repo-scan/{scan_id}/create-fix-pr`

**Body**:
```json
{
  "vulnerability_ids": ["uuid1", "uuid2"],
  "target_branch": "main"
}
```

**로직**:
1. 사용자의 GitHub token 조회
2. `trust-security/fix-{short_scan_id}` 브랜치 생성
3. 취약점별 처리:
   - **SCA**: `package.json`에서 버전 업데이트 (가장 안전, 1순위)
   - **SAST**: `before_code` → `after_code` 치환 (파일 읽기 → 수정 → 커밋)
   - **Secret**: 파일 삭제 + `.gitignore` 추가
4. PR 생성 (body에 수정된 취약점 목록)

**주의사항**:
- SCA부터 시작 (가장 안전하고 검증 가능)
- SAST는 `before_code` 정확도에 의존 → AI가 생성한 코드가 정확하지 않을 수 있음
- Secret은 파일 삭제만 (키 교체는 사용자 몫)

#### 2-3: Frontend

**보고서 페이지에 "Create Fix PR" 버튼 추가**
- GitHub 연동 안 된 경우: OAuth 연동 플로우
- 연동된 경우: 취약점 선택 → PR 생성
- PR URL 반환 → 새 탭으로 열기

---

## Phase 3: MCP Apply-Fix 도구 (우선순위: 낮음)

### 개요
MCP 서버에 `apply_fixes` 도구를 추가하여, IDE(Cursor/Claude Code) 내에서 AI가 직접 파일을 수정할 수 있도록 스캔 결과를 구조화된 fix 데이터로 반환.

### MCP 도구 추가

**파일**: `mcp-server/server.py`

```python
@mcp.tool()
async def get_fix_plan(scan_id: str, severity: str = "critical,high") -> str:
    """
    Get a structured fix plan for vulnerabilities found in a scan.
    Returns file paths, line numbers, before/after code for each fix.
    Use this data to apply fixes directly to the codebase.
    """
    # 1. Fetch scan results from backend API
    # 2. Filter by severity
    # 3. Return structured fix plan as formatted text
    # AI agent (Claude/Cursor) then uses this data to edit files directly
```

**반환 포맷**:
```
## Fix Plan for OWASP/NodeGoat (scan: abc123)

### Fix 1: app/routes/contributions.js:32
Type: SAST | Severity: HIGH | Code String Concat (CWE-95)
Replace:
  const preTax = eval(req.body.preTax);
With:
  const preTax = Number(req.body.preTax);

### Fix 2: package.json
Type: SCA | Severity: CRITICAL | Arbitrary Code Execution in underscore
Replace:
  "underscore": "1.8.3"
With:
  "underscore": "^1.13.6"

(... more fixes ...)
```

**중요**: MCP 도구는 "읽기 전용" — 실제 파일 수정은 AI 에이전트가 담당.
MCP는 "어디를 어떻게 고쳐야 하는지" 데이터만 제공하고,
Cursor/Claude Code의 AI가 그 데이터를 보고 직접 파일을 수정.

---

## 공통 참고사항

### 프로젝트 구조
```
backend/
  app/
    api/routes/
      scan.py          # URL scan 엔드포인트 (export 패턴 참고)
      repo_scan.py     # Repo scan 엔드포인트 (여기에 fix-prompt 추가)
    services/
      supabase_client.py  # DB 조회/저장
      claude_analyzer.py  # AI 분석 (before_code/after_code 생성)
      repo_scanner.py     # 스캐너 (Semgrep, Gitleaks, npm audit)
    models/
      schemas.py          # Pydantic 모델
    config.py             # 환경변수 설정

mcp-server/
  server.py              # MCP 도구 정의 (FastMCP)

components/trust/
  dashboard/
    dashboard-view.tsx   # 대시보드 메인 (Pro 게이팅 로직)
    VulnerabilityList.tsx # 취약점 리스트 렌더링
  client-app.tsx         # 앱 메인 컴포넌트

lib/
  api.ts                 # 프론트엔드 API 함수
  types.ts               # TypeScript 인터페이스

app/report/[scanId]/
  page.tsx               # 보고서 페이지 (서버 컴포넌트)
  report-client.tsx      # 보고서 클라이언트 (데이터 로딩)
```

### DB 테이블 구조

**repo_vulnerabilities** (핵심 테이블):
```sql
id UUID PRIMARY KEY
repo_scan_id UUID REFERENCES repo_scans(id)
vuln_type TEXT          -- 'secret' | 'sast' | 'sca'
name TEXT
severity TEXT           -- 'critical' | 'high' | 'medium' | 'low' | 'info'
file_path TEXT          -- 'app/routes/contributions.js'
line_number INTEGER     -- 32
code_snippet TEXT       -- 실제 소스코드 (context 포함)
description TEXT        -- AI 분석 설명
fix_suggestion TEXT     -- 평문 수정 제안
before_code TEXT        -- 취약 코드 (AI 생성)
after_code TEXT         -- 수정 코드 (AI 생성)
fix_steps JSONB         -- ["Step 1", "Step 2", ...]
package_name TEXT       -- SCA: 패키지명
installed_version TEXT  -- SCA: 현재 버전
fixed_version TEXT      -- SCA: 수정 버전
cve_id TEXT             -- SCA: CVE ID
pattern_id TEXT         -- SAST: Semgrep rule ID
ai_analyzed BOOLEAN     -- AI 분석 완료 여부
matched_locations JSONB -- 중복 발견 위치 목록
location_count INTEGER  -- 발견 위치 수
is_fixed BOOLEAN        -- 사용자가 Mark as Fixed
```

**vulnerabilities** (URL scan용, 구조 유사):
```sql
id UUID PRIMARY KEY
scan_id UUID REFERENCES scans(id)
template_id TEXT        -- Nuclei template ID
name TEXT
severity TEXT
matched_at TEXT         -- URL 경로
extracted_results JSONB
description TEXT
impact TEXT
before_code TEXT        -- AI 생성
after_code TEXT         -- AI 생성
fix_steps JSONB         -- AI 생성
fix_complexity TEXT     -- 'simple' | 'moderate' | 'complex'
ai_analyzed BOOLEAN
is_fixed BOOLEAN
```

### Pro 게이팅 패턴
```typescript
// dashboard-view.tsx에서 사용하는 패턴
if (subscription.plan !== "pro") {
  setUpgradeOpen(true);  // 업그레이드 모달 표시
  return;
}
```

### 배포
- **Backend**: GitHub Actions → Google Cloud Run (`asia-northeast3`)
  - Push to main → `.github/workflows/` 자동 배포
  - URL: `https://trust-backend-knnd76vaqq-du.a.run.app`
- **MCP Server**: GitHub Actions → Google Cloud Run
  - URL: `https://trust-mcp-knnd76vaqq-du.a.run.app`
- **Frontend**: Vercel 자동 배포
  - URL: `https://www.trust-scan.me`
- **DB**: Supabase (project: `sdqhirgvqplcdjmgbjxj`)

### 환경변수 (backend/.env)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `ANTHROPIC_API_KEY` (Claude 분석용)
- `GITHUB_TOKEN` (private repo 스캔용)
- `PADDLE_API_KEY` (결제)

---

## Phase 1 병렬 작업 분배

### Agent 1: Backend fix-prompt API
**작업 범위**: `backend/` 디렉토리만
1. `backend/app/api/routes/repo_scan.py`에 `GET /api/repo-scan/{scan_id}/fix-prompt` 추가
2. `backend/app/api/routes/scan.py`에 `GET /api/scan/{scan_id}/fix-prompt` 추가
3. 프롬프트 빌더 유틸 함수 작성 (마크다운 포맷)
4. severity 필터, vuln_count 제한 파라미터
5. Pro 게이팅은 프론트에서 처리하므로 백엔드는 제한 없이 반환

### Agent 2: Frontend UI
**작업 범위**: `components/`, `lib/`, `app/` 디렉토리
1. `lib/api.ts`에 `getFixPrompt()` 함수 추가
2. `components/trust/dashboard/FixPromptModal.tsx` 새 파일 생성
3. `components/trust/dashboard/dashboard-view.tsx`에 버튼 + Pro 게이팅 추가
4. 클립보드 복사 + .md 다운로드 기능
5. 무료 유저: 프롬프트 일부만 노출 (Critical 2개) + "Get Full Fix Plan (Pro)" CTA

### Agent 3: MCP get_fix_plan 도구 (선택)
**작업 범위**: `mcp-server/` 디렉토리만
1. `mcp-server/server.py`에 `get_fix_plan()` 도구 추가
2. 백엔드 fix-prompt API 호출 → 구조화된 텍스트 반환
3. 기존 `_format_repo_scan_result()` 포맷팅 패턴 참고
