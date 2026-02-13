# Repo Scanner 오탐(False Positive) 개선 가이드

> **작성일**: 2026-02-13
> **대상 파일**: `backend/app/services/repo_scanner.py`
> **배경**: 외부 리뷰에서 스캐너의 오탐/심각도 과장 문제가 지적됨

---

## 1. 문제 요약

현재 스캐너는 **정적 패턴 매칭**만 수행하여, 다음 3가지 유형의 오탐이 발생합니다.

| # | 문제 | 심각도 | 난이도 |
|---|------|--------|--------|
| A | Supabase anon key를 service_role key로 오분류 | **높음** - Critical 오탐 | 쉬움 |
| B | 정적 문자열 dangerouslySetInnerHTML을 XSS로 오탐 | 중간 - High 오탐 | 중간 |
| C | UUID를 Heroku API Key로 오탐 | 중간 - 노이즈 | 쉬움 |
| D | .env.example / 문서 내 플레이스홀더를 시크릿으로 오탐 | 낮음 | 쉬움 |

---

## 2. 문제 A: Supabase JWT anon vs service_role 구분 불가

### 현재 코드 (repo_scanner.py:118-124)

```python
{
    "id": "supabase-service-role",
    "name": "Supabase Service Role Key",
    "regex": r"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{50,}\.[A-Za-z0-9_-]{20,}",
    "severity": "critical",
    "description": "Supabase service role key (JWT) detected. This bypasses RLS.",
},
```

### 문제점

Supabase의 anon key와 service_role key는 **같은 JWT 헤더**(`eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9`)를 사용합니다. 현재 정규식은 이 헤더만 보고 무조건 "Service Role Key"로 분류하지만, payload를 base64 디코딩하면 `"role"` 필드로 구분할 수 있습니다.

- `"role": "anon"` → 클라이언트용 공개 키 (RLS 적용됨)
- `"role": "service_role"` → 서버용 관리 키 (RLS 우회)

### 수정 방안

**`_scan_secrets` 메서드 내부** 또는 별도 헬퍼에서 JWT payload를 디코딩하여 role을 확인합니다.

```python
import base64

def _classify_supabase_jwt(token: str) -> tuple[str, str, str]:
    """
    Supabase JWT를 디코딩하여 role 기반으로 분류합니다.

    Returns:
        (name, severity, description) 튜플
    """
    try:
        # JWT의 두 번째 파트 (payload) 추출
        parts = token.split(".")
        if len(parts) < 2:
            return ("Supabase JWT Key", "high", "Supabase JWT detected.")

        # base64url 디코딩 (패딩 보정)
        payload_b64 = parts[1]
        payload_b64 += "=" * (4 - len(payload_b64) % 4)
        payload_bytes = base64.urlsafe_b64decode(payload_b64)
        payload = json.loads(payload_bytes)

        role = payload.get("role", "unknown")

        if role == "service_role":
            return (
                "Supabase Service Role Key",
                "critical",
                "Supabase service_role key detected. This bypasses ALL RLS policies."
            )
        elif role == "anon":
            return (
                "Supabase Anon Key (Public)",
                "low",
                "Supabase anon key detected. This is a public client key (RLS still applies), "
                "but hardcoding keys is not recommended. Use environment variables."
            )
        else:
            return (
                f"Supabase JWT Key (role: {role})",
                "high",
                f"Supabase JWT with role '{role}' detected."
            )
    except Exception:
        # 디코딩 실패 시 기본값
        return ("Supabase JWT Key", "high", "Supabase JWT detected but could not determine role.")
```

**`_scan_secrets`에서 supabase 패턴 히트 시 후처리:**

```python
# repo_scanner.py의 _scan_secrets 메서드 내부, 취약점 append 직전에 추가:

if pattern["id"] == "supabase-service-role":
    name, severity, description = _classify_supabase_jwt(matched_text)
    # 오버라이드
    vuln_entry["name"] = name
    vuln_entry["severity"] = severity
    vuln_entry["description"] = description
```

### 구체적 수정 위치

- **파일**: `backend/app/services/repo_scanner.py`
- **추가할 함수**: `_classify_supabase_jwt()` → 파일 상단 유틸리티 영역 (510번 라인 근처)
- **수정할 메서드**: `_scan_secrets()` (656-687번 라인)
  - 676번 라인의 `self.vulnerabilities.append({...})` 직전에 조건부 오버라이드 로직 삽입

---

## 3. 문제 B: dangerouslySetInnerHTML 컨텍스트 분석 없음

### 현재 코드 (repo_scanner.py:224-232)

```python
{
    "id": "xss-dangerously-set",
    "name": "Potential XSS (dangerouslySetInnerHTML)",
    "regex": r"dangerouslySetInnerHTML",
    "severity": "high",
    "description": "dangerouslySetInnerHTML can lead to XSS if input is not sanitized.",
    "fix_suggestion": "Sanitize HTML with DOMPurify before using dangerouslySetInnerHTML.",
    "file_types": {".js", ".ts", ".jsx", ".tsx"},
},
```

### 문제점

`dangerouslySetInnerHTML`을 사용하는 **모든** 코드를 High로 잡지만, 실제로는:
- Google Analytics 초기화 스크립트 (정적 문자열) → **위험 없음**
- JSON-LD 구조화 데이터 (정적 JSON) → **위험 없음**
- 사용자 입력을 직접 넣는 경우 → **위험함**

### 수정 방안

패턴 매칭 후 **주변 코드 컨텍스트를 분석**하여 심각도를 조정합니다.

```python
# 안전한 패턴 목록 (정적 문자열로 간주)
SAFE_DANGEROUSLY_PATTERNS = [
    r"__html:\s*`[^$]*`",          # 변수 보간 없는 템플릿 리터럴
    r"__html:\s*['\"][^'\"]*['\"]", # 단순 문자열 리터럴
    r"GoogleAnalytics",             # GA 초기화 컴포넌트
    r"JsonLd|json-ld|jsonld",       # JSON-LD 구조화 데이터
    r"gtag|gtm|analytics",          # Analytics 관련
]

def _is_safe_dangerously_set_inner_html(lines: list[str], line_idx: int) -> bool:
    """
    dangerouslySetInnerHTML 사용이 안전한 패턴인지 확인합니다.
    주변 ±5줄의 컨텍스트를 분석합니다.
    """
    start = max(0, line_idx - 5)
    end = min(len(lines), line_idx + 6)
    context = "\n".join(lines[start:end])

    for safe_pattern in SAFE_DANGEROUSLY_PATTERNS:
        if re.search(safe_pattern, context, re.IGNORECASE):
            return True

    # 변수가 __html에 들어가는지 확인
    current_line = lines[line_idx]
    # __html: someVariable 또는 __html: props.something 패턴
    if re.search(r"__html:\s*(?:props\.|state\.|data\.|response|fetch|input|user)", current_line):
        return False  # 변수 사용 → 위험

    # __html: `...${...}` 패턴 (변수 보간 있는 템플릿 리터럴)
    if re.search(r"__html:\s*`[^`]*\$\{", current_line):
        return False  # 동적 값 → 위험

    return False  # 기본은 위험으로 판단 (보수적)
```

**`_scan_sast`에서 후처리:**

```python
# _scan_sast 메서드 내부, 패턴 매칭 후:

if pattern["id"] == "xss-dangerously-set":
    if _is_safe_dangerously_set_inner_html(lines, line_idx):
        # 안전한 패턴이면 severity를 info로 낮춤
        vuln_entry["severity"] = "info"
        vuln_entry["description"] = (
            "dangerouslySetInnerHTML used with static content (likely safe). "
            "Verify no user input flows into this value."
        )
```

### 구체적 수정 위치

- **추가할 상수**: `SAFE_DANGEROUSLY_PATTERNS` → SAST 패턴 정의 뒤 (359번 라인 근처)
- **추가할 함수**: `_is_safe_dangerously_set_inner_html()` → 유틸리티 영역
- **수정할 메서드**: `_scan_sast()` (689-725번 라인)
  - 713번 라인의 `self.vulnerabilities.append({...})` 직전에 조건부 심각도 조정

---

## 4. 문제 C: UUID를 Heroku API Key로 오탐

### 현재 코드 (repo_scanner.py:181-187)

```python
{
    "id": "heroku-api-key",
    "name": "Heroku API Key",
    "regex": r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
    "severity": "low",
    "description": "Possible Heroku API key (UUID format) detected.",
},
```

### 문제점

이 정규식은 **모든 UUID v4 형태**를 잡습니다. UUID는 매우 흔하게 사용되며 (Supabase row ID, crypto.randomUUID(), 세션 ID 등) 대부분 시크릿이 아닙니다.

실제 테스트 결과 9개의 "Heroku API Key"가 탐지되었으나, 해당 repo는 Heroku를 사용하지 않으며 모두 Supabase의 UUID 응답이었습니다.

### 수정 방안

**옵션 1 (권장)**: Heroku 관련 컨텍스트가 있을 때만 탐지

```python
{
    "id": "heroku-api-key",
    "name": "Heroku API Key",
    "regex": r"(?:HEROKU|heroku).*[=:]\s*['\"]?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})['\"]?",
    "severity": "medium",  # Heroku 컨텍스트가 확실하면 medium으로 승격
    "description": "Heroku API key detected.",
},
```

**옵션 2**: 이 패턴을 완전히 제거하고, generic-secret 패턴에 의존

### 구체적 수정 위치

- **파일**: `backend/app/services/repo_scanner.py`
- **수정할 라인**: 181-187번

---

## 5. 문제 D: .env.example / 문서 내 플레이스홀더 오탐

### 문제점

`.env.example`, `README.md`, `ENV_SETUP_GUIDE.md` 같은 파일에 있는 플레이스홀더 값도 시크릿으로 잡힙니다.

### 수정 방안

시크릿 스캔 시 특정 파일을 제외하거나 심각도를 낮춥니다.

```python
# 시크릿 스캔에서 심각도를 낮출 파일 패턴
SECRET_REDUCED_SEVERITY_FILES = {
    ".env.example", ".env.sample", ".env.template",
    "README.md", "CONTRIBUTING.md", "SETUP.md",
}

def _should_reduce_secret_severity(file_path: str) -> bool:
    """문서/예시 파일의 시크릿은 심각도를 낮춥니다."""
    filename = Path(file_path).name
    if filename in SECRET_REDUCED_SEVERITY_FILES:
        return True
    # docs/ 폴더 내의 .md 파일
    if "/docs/" in file_path and file_path.endswith(".md"):
        return True
    return False
```

**_scan_secrets에서 적용:**

```python
severity = pattern["severity"]
if _should_reduce_secret_severity(rel_path):
    severity = "info"
    description += " (Found in documentation/example file - may be a placeholder.)"
```

### 구체적 수정 위치

- **추가할 상수**: `SECRET_REDUCED_SEVERITY_FILES` → 설정 영역 (38번 라인 근처)
- **추가할 함수**: `_should_reduce_secret_severity()`
- **수정할 메서드**: `_scan_secrets()` (656-687번 라인)

---

## 6. 추가 개선 사항 (선택)

### 6-1. innerHTML 패턴도 동일하게 컨텍스트 분석

`innerHTML =`도 (SAST 패턴 ID: `xss-innerhtml`) dangerouslySetInnerHTML과 동일한 문제가 있습니다. 정적 문자열 할당인 경우 severity를 낮추는 로직을 추가할 수 있습니다.

### 6-2. AI 분석 통합 (장기 과제)

현재 `ai_analyzed: false` 필드가 있지만 사용되지 않습니다. 오탐 가능성이 높은 취약점에 대해 Claude API로 코드 컨텍스트를 보내서 진짜 위험한지 판단하는 2차 분석을 추가할 수 있습니다.

```
Flow: 패턴 매칭 → 후보 취약점 목록 → Claude AI 2차 분석 → 최종 결과
```

이는 스캔 시간이 늘어나므로 `scan_type: "deep"` 옵션으로 분리하는 것을 권장합니다.

### 6-3. 점수 계산 개선

현재 `calculate_repo_score()`는 취약점 개수 × 고정 감점으로 계산합니다. 오탐이 줄어들면 점수 정확도도 자동으로 올라가지만, 추가로:

- 같은 패턴의 반복 탐지는 감점을 줄임 (diminishing penalty)
- `info` 등급은 감점하지 않음
- 파일 수 대비 취약점 비율도 반영

---

## 7. 테스트 방법

수정 후 아래 명령으로 테스트:

```bash
# 백엔드 서버 시작
cd backend && uvicorn app.main:app --port 8080

# 테스트 스캔 실행
curl -X POST http://localhost:8080/api/repo-scan \
  -H "Content-Type: application/json" \
  -d '{"repo_url": "https://github.com/Jaden-JJH/behind-v2", "branch": "main"}'

# scan_id로 결과 확인
curl http://localhost:8080/api/repo-scan/{scan_id} | python3 -m json.tool
```

### 검증 포인트

| 항목 | 수정 전 | 수정 후 기대값 |
|------|---------|---------------|
| test_rpc.js의 Supabase anon key | Critical "Service Role Key" | Low "Anon Key (Public)" |
| supabase/info.tsx의 실제 service_role key | Critical | Critical (변동 없음) |
| GoogleAnalytics.tsx의 dangerouslySetInnerHTML | High "XSS" | Info "Static content (likely safe)" |
| JsonLd.tsx의 dangerouslySetInnerHTML | High "XSS" | Info "Static content (likely safe)" |
| UUID 형태의 Supabase row ID | Low "Heroku API Key" | 탐지 안 됨 |
| ENV_SETUP_GUIDE.md의 API key 예시 | Medium "Generic API Key" | Info "Found in documentation" |
| 전체 점수 | 0/100 (Grade F) | 점수 상승 기대 (Critical 3→1 등) |

---

## 8. 수정 우선순위

1. **문제 A** (Supabase JWT 디코딩) - 가장 임팩트 큼, 구현 쉬움
2. **문제 C** (Heroku/UUID 오탐) - 노이즈 제거, 정규식만 수정
3. **문제 D** (문서 파일 제외) - 간단한 조건 추가
4. **문제 B** (dangerouslySetInnerHTML 컨텍스트) - 약간 복잡하지만 가치 높음

---

## 9. 참고: 현재 아키텍처

```
backend/
├── app/
│   ├── services/
│   │   └── repo_scanner.py    ← 수정 대상 (이 파일만 수정하면 됨)
│   ├── api/routes/
│   │   └── repo_scan.py       ← API 엔드포인트 (수정 불필요)
│   └── services/
│       └── supabase_client.py ← DB 저장 (수정 불필요)
```

프론트엔드는 수정 불필요합니다. 백엔드에서 severity가 정확하게 내려오면 대시보드에 그대로 반영됩니다.

---

## 10. 프로덕션 배포 및 테스트 (필수)

> **중요**: GitHub Repo 스캔 기능은 **로컬 테스트만 완료**된 상태입니다. 프로덕션 환경에서의 테스트는 아직 수행되지 않았습니다.

### 현재 상태

- **로컬 테스트 (완료)**: `localhost:8080` 백엔드 + `localhost:3001` 프론트엔드에서 전체 플로우 정상 작동 확인
  - 테스트 대상: `https://github.com/Jaden-JJH/behind-v2`
  - 결과: 27개 취약점 탐지, 대시보드 정상 표시, 필터/상세보기 동작 확인
- **프로덕션 테스트 (미완료)**: Cloud Run 배포 후 실제 환경에서 검증 필요

### 프로덕션 배포 전 확인사항

1. **백엔드 환경변수**: Cloud Run에 아래 환경변수가 설정되어 있는지 확인
   - `GITHUB_TOKEN`: private repo 스캔 시 필요 (public만 지원하면 없어도 됨)
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`: 이미 설정되어 있을 것

2. **Supabase 테이블**: `repo_scans`와 `repo_vulnerabilities` 테이블이 프로덕션 DB에 생성되어 있는지 확인
   - 스키마: `supabase/schema.sql` 하단 참조
   - RLS 정책이 적용되어 있는지 확인

3. **Cloud Run 디스크/권한**: `git clone`을 위한 임시 디렉토리 쓰기 권한 확인
   - Cloud Run은 `/tmp`에 쓰기 가능하므로 기본적으로 동작해야 함
   - 단, 큰 repo 클론 시 메모리/디스크 제한에 걸릴 수 있음

4. **CSP 헤더**: `next.config.js`에서 `connect-src`에 프로덕션 백엔드 URL이 포함되어 있는지 확인
   - 현재: `https://trust-backend-knnd76vaqq-du.a.run.app` 포함됨

### 프로덕션 배포 후 테스트 체크리스트

```
[ ] 프로덕션 URL 접속 → GitHub Repo 탭 표시 확인
[ ] repo URL 입력 (https://github.com/Jaden-JJH/behind-v2) → Scan Now 클릭
[ ] 스캐닝 뷰: 진행률 폴링 + 로그 메시지 표시 확인
[ ] 대시보드 뷰: 레포 정보 배너 (repo name, branch, commit, files scanned)
[ ] 대시보드 뷰: 취약점 목록 + 타입 필터 (Secret/Code/Dependency)
[ ] 대시보드 뷰: 취약점 상세 (파일 경로, 코드 스니펫, SCA 패키지 정보)
[ ] 대시보드 뷰: "View on GitHub" 링크 동작
[ ] 대시보드 뷰: Share Report / Export 동작
[ ] 랜딩 페이지: Recent Repo Scans 목록에 스캔 결과 표시
[ ] 에러 케이스: 존재하지 않는 repo URL → 에러 메시지 표시
[ ] 에러 케이스: private repo (토큰 없이) → 적절한 에러 처리
```

### 알려진 제한사항

- 큰 repo (파일 10,000개 이상)는 `MAX_FILES` 제한으로 일부만 스캔됨
- `git clone --depth 1`만 지원 (히스토리 기반 시크릿 탐지 불가)
- private repo는 `GITHUB_TOKEN` 환경변수가 설정된 경우에만 지원
- 스캔 타임아웃: clone 120초 + OSV API 조회 패키지당 30초
