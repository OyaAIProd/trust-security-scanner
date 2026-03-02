# Context-Aware Auto-Fix 고도화 로드맵

> **목적**: AI 수정 코드의 실제 적용 가능성을 높이기 위해, 단일 파일/스니펫 기반 분석에서 프로젝트 전체 컨텍스트를 이해하는 분석으로 전환
> **작성일**: 2026-03-01
> **현재 버전**: V2.12 (Web Push 완료 시점)

---

## 1. 현재의 문제와 한계점

### 1-1. 단일 스니펫 기반 분석의 근본적 한계

현재 `claude_analyzer.py`의 `_build_repo_analysis_prompt()`는 취약점 하나에 대해 다음 정보만 Claude에게 전달한다:

```
- vuln_type, name, severity
- file_path, line_number
- code_snippet (해당 라인 전후 몇 줄)
- description (스캐너가 준 설명)
- SCA: package_name, installed_version, fixed_version
```

**이것만으로는 실제로 적용 가능한 수정 코드를 생성할 수 없다.** 구체적인 실패 사례:

| 문제 상황 | 예시 | 왜 실패하는가 |
|-----------|------|-------------|
| **import 누락** | `eval()` → `Number()` 수정 제안 시, 실제 파일이 TypeScript이고 커스텀 validator가 이미 존재 | AI가 파일 전체를 안 보니 기존 유틸 함수를 모름 |
| **프레임워크 무시** | Express.js 프로젝트에 일반 Node.js 패턴으로 수정 제안 | 프로젝트가 어떤 프레임워크를 쓰는지 모름 |
| **의존 관계 파손** | 함수 시그니처를 바꿨는데, 다른 5개 파일에서 호출 중 | 호출부를 전혀 모름 |
| **코드 스타일 불일치** | 프로젝트는 single quote + semicolon-free인데, 수정 코드는 double quote + semicolon | 프로젝트 컨벤션을 모름 |
| **SCA 연쇄 실패** | `lodash` 4.x → 5.x 업그레이드 제안했는데, breaking change로 빌드 깨짐 | 실제 사용 패턴을 모름 |
| **중복 수정** | 같은 패턴의 취약점이 10개 파일에 있는데, 일관성 없이 각각 다른 방식으로 수정 제안 | 취약점을 개별 분석하므로 일관성 없음 |

### 1-2. PR Auto-Fix의 코드 매칭 실패

`backend/app/api/routes/github.py`의 PR 생성 로직에서 `before_code`로 원본 파일을 검색해 치환하는데:

- **AI가 생성한 `before_code`는 실제 코드와 미묘하게 다를 수 있다** (들여쓰기, 공백, 주석 유무)
- 현재 3단계 매칭(exact → whitespace-normalized → line-by-line)이 있지만, 여전히 매칭률이 낮다
- 파일이 스캔 이후 변경된 경우 완전히 실패한다

### 1-3. 캐싱의 부작용

```python
cache_key = f"repo:{CACHE_VERSION}:{cache_id}"  # pattern_id 기반
```

같은 Semgrep 패턴(예: `eval()` 사용)이라도, **프로젝트마다 수정 방법은 완전히 달라야 한다.** 그런데 현재는 패턴 ID 기반으로 캐싱하므로, 프로젝트 A의 수정 코드가 프로젝트 B에도 그대로 반환될 수 있다.

---

## 2. 미래 원하는 지점 (Target State)

### 핵심 목표

> **"AI가 제안한 수정 코드를 사용자가 검토 없이 PR Merge할 수 있는 수준"**

이것이 되려면:

1. **수정 코드가 프로젝트의 코드 스타일, 프레임워크, 패턴을 따른다**
2. **수정이 다른 파일의 동작을 깨뜨리지 않는다**
3. **같은 유형의 취약점은 프로젝트 전체에서 일관된 방식으로 수정된다**
4. **SCA 업그레이드 시 breaking change를 미리 경고한다**

### 정량 목표

| 지표 | 현재 추정 | 목표 |
|------|----------|------|
| PR 생성 성공률 (코드 매칭) | ~50% | 90%+ |
| 수정 코드 빌드 통과율 | 측정 불가 | 80%+ |
| 사용자 수정 없이 Merge 가능 비율 | ~10% | 50%+ |
| 일관성 (같은 패턴 → 같은 방식 수정) | 없음 | 90%+ |

---

## 3. 상세 실행 계획

### Phase 0: 측정 기반 구축 (1주)

**목표**: 현재 상태를 정량적으로 파악할 수 없으면 개선도 측정할 수 없다.

#### 0-1. Fix Quality 트래킹 테이블

```sql
CREATE TABLE fix_quality_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id UUID NOT NULL,
  vulnerability_id UUID NOT NULL,
  -- 매칭 단계
  code_match_strategy TEXT,       -- 'exact' | 'whitespace' | 'line_by_line' | 'failed'
  code_match_success BOOLEAN,
  -- PR 결과
  pr_id INTEGER,
  pr_merged BOOLEAN,
  pr_merge_without_edit BOOLEAN,  -- 사용자가 수정 없이 머지했는가
  -- 사용자 피드백
  user_rating INTEGER,            -- 1-5
  user_comment TEXT,
  -- 메타
  context_level TEXT,             -- 'snippet' | 'file' | 'project' (어떤 수준의 컨텍스트로 분석했는지)
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### 0-2. PR Webhook으로 Merge 추적

- GitHub Webhook(`pull_request` 이벤트)을 받아서, Trust가 만든 PR의 merge/close 여부를 자동 기록
- 이 데이터가 쌓여야 "어떤 유형의 취약점에서 수정 품질이 낮은지" 파악 가능

#### 0-3. 프론트엔드 피드백 UI

- PR 생성 후 리포트 페이지에 "이 수정이 도움이 되었나요?" 👍👎 버튼
- 간단하지만, 가장 직접적인 품질 신호

---

### Phase 1: 파일 레벨 컨텍스트 (2주)

**목표**: code_snippet 수준 → 해당 파일 전체를 이해하는 수준으로 확장

#### 1-1. 파일 전문 읽기

현재 Semgrep/Gitleaks는 취약한 라인 주변 몇 줄만 `code_snippet`으로 저장한다. 이것을 확장:

```python
# repo_scanner.py 스캔 시점에 파일 전문 저장
async def _enrich_vulnerability(self, vuln: dict, repo_path: str):
    file_path = vuln.get("file_path")
    if file_path:
        full_path = os.path.join(repo_path, file_path)
        if os.path.exists(full_path) and os.path.getsize(full_path) < 100_000:  # 100KB 제한
            with open(full_path, "r", errors="ignore") as f:
                vuln["file_content"] = f.read()
            vuln["file_language"] = self._detect_language(file_path)
```

**저장 방식**: `file_content`는 DB에 넣지 않고, 분석 시점에만 메모리에 유지 (스캔 → AI 분석 → 폐기).

#### 1-2. 프롬프트 확장

```python
def _build_repo_analysis_prompt_v2(self, vulnerability: dict) -> str:
    parts = [
        "Analyze the following source code security finding.",
        "",
        f"**Vulnerability Type**: {vulnerability.get('vuln_type')}",
        f"**Name**: {vulnerability.get('name')}",
        f"**Severity**: {vulnerability.get('severity')}",
        f"**File**: {vulnerability.get('file_path')}",
        f"**Line**: {vulnerability.get('line_number')}",
    ]

    # 핵심 변경: 파일 전문 제공
    file_content = vulnerability.get("file_content")
    if file_content:
        parts.append("")
        parts.append("**Full File Content**:")
        parts.append(f"```{vulnerability.get('file_language', '')}")
        parts.append(file_content)
        parts.append("```")
        parts.append("")
        parts.append(
            "IMPORTANT: Your before_code and after_code MUST match the exact "
            "indentation, quotes, and style used in this file. "
            "Preserve the existing code conventions."
        )
    else:
        # 폴백: 기존 스니펫
        code_snippet = vulnerability.get("code_snippet")
        if code_snippet:
            parts.append(f"**Code Snippet**:\n```\n{code_snippet}\n```")

    # ... 나머지 기존 로직 유지

    return "\n".join(parts)
```

#### 1-3. 캐시 키 프로젝트 격리

```python
# Before (프로젝트 무관하게 같은 패턴이면 같은 캐시)
cache_key = f"repo:{CACHE_VERSION}:{cache_id}"

# After (프로젝트 + 파일 해시 기반)
import hashlib
file_hash = hashlib.md5(
    vulnerability.get("file_content", "").encode()
).hexdigest()[:8]
cache_key = f"repo:{CACHE_VERSION}:{repo_name}:{cache_id}:{file_hash}"
```

#### 1-4. 기대 효과

- `before_code`가 실제 파일의 코드와 정확히 일치 → **PR 매칭률 대폭 향상**
- 파일의 코드 스타일을 AI가 볼 수 있으므로 → **스타일 일관성 확보**
- 파일 내의 import, 기존 함수를 볼 수 있으므로 → **기존 유틸 활용 가능**

---

### Phase 2: 프로젝트 메타 컨텍스트 (2주)

**목표**: 프로젝트가 어떤 언어/프레임워크/구조인지 AI에게 알려주기

#### 2-1. 프로젝트 프로필 수집

스캔 시점에 레포를 클론한 상태이므로, 추가 비용 없이 메타 정보를 수집할 수 있다:

```python
class ProjectProfiler:
    """스캔 시점에 프로젝트 메타 정보를 수집"""

    async def profile(self, repo_path: str) -> dict:
        profile = {}

        # 1. 언어 & 프레임워크 감지
        profile["languages"] = self._detect_languages(repo_path)
        profile["frameworks"] = self._detect_frameworks(repo_path)

        # 2. 패키지 매니저 & 의존성
        profile["package_manager"] = self._detect_package_manager(repo_path)
        profile["key_dependencies"] = self._get_key_dependencies(repo_path)

        # 3. 코드 스타일 (린터 설정에서 추출)
        profile["code_style"] = self._detect_code_style(repo_path)

        # 4. 프로젝트 구조 (디렉토리 트리, 주요 진입점)
        profile["structure"] = self._get_directory_summary(repo_path)

        return profile

    def _detect_frameworks(self, repo_path: str) -> list[str]:
        """package.json, requirements.txt, go.mod 등에서 프레임워크 감지"""
        frameworks = []

        # Node.js
        pkg_json = os.path.join(repo_path, "package.json")
        if os.path.exists(pkg_json):
            with open(pkg_json) as f:
                pkg = json.load(f)
            deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
            if "next" in deps: frameworks.append("Next.js")
            if "express" in deps: frameworks.append("Express.js")
            if "react" in deps: frameworks.append("React")
            if "vue" in deps: frameworks.append("Vue.js")
            if "fastify" in deps: frameworks.append("Fastify")
            # ...

        # Python
        req_txt = os.path.join(repo_path, "requirements.txt")
        pyproject = os.path.join(repo_path, "pyproject.toml")
        if os.path.exists(req_txt) or os.path.exists(pyproject):
            content = ""
            if os.path.exists(req_txt):
                with open(req_txt) as f: content = f.read()
            if "django" in content.lower(): frameworks.append("Django")
            if "flask" in content.lower(): frameworks.append("Flask")
            if "fastapi" in content.lower(): frameworks.append("FastAPI")

        return frameworks

    def _detect_code_style(self, repo_path: str) -> dict:
        """린터/포매터 설정에서 코드 스타일 추출"""
        style = {}

        # ESLint
        for eslint_file in [".eslintrc.json", ".eslintrc.js", ".eslintrc.yml"]:
            path = os.path.join(repo_path, eslint_file)
            if os.path.exists(path):
                style["linter"] = "eslint"
                style["config_file"] = eslint_file
                break

        # Prettier
        prettier_path = os.path.join(repo_path, ".prettierrc")
        if os.path.exists(prettier_path):
            with open(prettier_path) as f:
                try:
                    prettier_config = json.load(f)
                    style["quotes"] = "single" if prettier_config.get("singleQuote") else "double"
                    style["semicolons"] = prettier_config.get("semi", True)
                    style["tab_width"] = prettier_config.get("tabWidth", 2)
                except json.JSONDecodeError:
                    pass

        # EditorConfig
        ec_path = os.path.join(repo_path, ".editorconfig")
        if os.path.exists(ec_path):
            style["editor_config"] = True

        return style

    def _get_directory_summary(self, repo_path: str, max_depth: int = 2) -> str:
        """프로젝트 구조를 간략히 요약 (디렉토리 트리 top-level)"""
        lines = []
        for root, dirs, files in os.walk(repo_path):
            # Skip hidden dirs, node_modules, etc.
            dirs[:] = [
                d for d in dirs
                if not d.startswith(".") and d not in ("node_modules", "__pycache__", ".next", "dist", "build", "venv")
            ]
            depth = root.replace(repo_path, "").count(os.sep)
            if depth >= max_depth:
                dirs.clear()
                continue
            indent = "  " * depth
            dir_name = os.path.basename(root) or os.path.basename(repo_path)
            lines.append(f"{indent}{dir_name}/")
        return "\n".join(lines[:50])  # 최대 50줄
```

#### 2-2. 프로필을 프롬프트에 주입

```python
def _build_project_context_block(self, profile: dict) -> str:
    """프로젝트 메타 정보를 프롬프트 블록으로 변환"""
    lines = ["## Project Context"]

    if profile.get("languages"):
        lines.append(f"- **Languages**: {', '.join(profile['languages'])}")
    if profile.get("frameworks"):
        lines.append(f"- **Frameworks**: {', '.join(profile['frameworks'])}")
    if profile.get("package_manager"):
        lines.append(f"- **Package Manager**: {profile['package_manager']}")

    style = profile.get("code_style", {})
    if style:
        style_parts = []
        if "quotes" in style: style_parts.append(f"{style['quotes']} quotes")
        if "semicolons" in style: style_parts.append("semicolons" if style["semicolons"] else "no semicolons")
        if "tab_width" in style: style_parts.append(f"{style['tab_width']}-space indent")
        if style_parts:
            lines.append(f"- **Code Style**: {', '.join(style_parts)}")

    if profile.get("key_dependencies"):
        deps = profile["key_dependencies"][:10]  # 상위 10개만
        lines.append(f"- **Key Dependencies**: {', '.join(deps)}")

    if profile.get("structure"):
        lines.append(f"\n**Project Structure**:\n```\n{profile['structure']}\n```")

    lines.append("")
    lines.append(
        "IMPORTANT: Your fix code MUST follow this project's conventions. "
        "Use the same framework patterns, code style, and import conventions."
    )

    return "\n".join(lines)
```

#### 2-3. 프로필 DB 저장 (재분석 시 재활용)

```sql
ALTER TABLE repo_scans ADD COLUMN project_profile JSONB;
```

스캔 완료 시 `project_profile`을 저장해두면, AI 재분석이나 Fix Prompt 생성 시 레포를 다시 클론하지 않아도 프로필을 활용할 수 있다.

#### 2-4. 기대 효과

- AI가 "이 프로젝트는 Next.js + TypeScript + Prettier(single quote, no semi)"를 알게 됨
- 수정 코드가 프로젝트 컨벤션과 일치
- 프레임워크별 관용적 패턴 사용 (Express middleware, Next.js API route 등)

---

### Phase 3: 의존 관계 분석 (3주)

**목표**: 수정이 다른 파일에 미치는 영향을 파악하고, 연쇄 수정을 제안

이 단계가 가장 어렵고, 가장 효과가 크다.

#### 3-1. 호출 관계 수집 (Lightweight)

완전한 AST 파싱은 비용이 크므로, grep 기반의 경량 분석으로 시작:

```python
class DependencyAnalyzer:
    """취약한 함수/변수의 사용처를 찾는 경량 분석기"""

    async def find_usages(self, repo_path: str, vulnerability: dict) -> list[dict]:
        """취약 코드가 참조되는 다른 파일들을 찾기"""
        usages = []
        file_path = vulnerability.get("file_path", "")
        code_snippet = vulnerability.get("code_snippet", "")

        # 1. 취약 코드에서 함수/변수명 추출
        symbols = self._extract_symbols(code_snippet, file_path)

        # 2. 프로젝트 전체에서 해당 심볼 검색
        for symbol in symbols:
            grep_results = await self._grep_symbol(repo_path, symbol, exclude=file_path)
            for result in grep_results:
                usages.append({
                    "file": result["file"],
                    "line": result["line"],
                    "context": result["context"],  # 전후 3줄
                    "symbol": symbol,
                    "usage_type": self._classify_usage(result["context"], symbol),
                    # 'import' | 'call' | 'assignment' | 'unknown'
                })

        return usages[:20]  # 최대 20개 사용처

    def _extract_symbols(self, code_snippet: str, file_path: str) -> list[str]:
        """코드 스니펫에서 의미 있는 심볼(함수명, 변수명) 추출"""
        symbols = []
        ext = os.path.splitext(file_path)[1]

        # 함수 정의 패턴
        patterns = [
            r'(?:function|def|async def)\s+(\w+)',          # function foo / def foo
            r'(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(', # const foo = (
            r'(?:export\s+(?:default\s+)?)?(?:class)\s+(\w+)',   # class Foo
            r'(\w+)\s*\(',                                       # foo( (함수 호출)
        ]

        for pattern in patterns:
            matches = re.findall(pattern, code_snippet)
            for match in matches:
                if len(match) > 2 and match not in ('if', 'for', 'while', 'return', 'const', 'let', 'var'):
                    symbols.append(match)

        return list(set(symbols))[:5]  # 최대 5개 심볼

    async def _grep_symbol(self, repo_path: str, symbol: str, exclude: str) -> list[dict]:
        """프로젝트에서 심볼 사용처를 grep으로 검색"""
        results = []
        try:
            proc = await asyncio.create_subprocess_exec(
                "grep", "-rn", "--include=*.{js,ts,jsx,tsx,py,go,java,rb}",
                "-l", symbol, repo_path,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
            )
            stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=10)

            for line in stdout.decode().strip().split("\n"):
                if line and exclude not in line:
                    rel_path = os.path.relpath(line.strip(), repo_path)
                    # 각 파일에서 해당 심볼 주변 컨텍스트 추출
                    context = await self._get_context(line.strip(), symbol)
                    if context:
                        results.append({
                            "file": rel_path,
                            "line": context["line_number"],
                            "context": context["text"],
                        })
        except Exception:
            pass

        return results
```

#### 3-2. 의존 관계를 프롬프트에 포함

```python
# 프롬프트에 추가되는 블록
def _build_dependency_block(self, usages: list[dict]) -> str:
    if not usages:
        return ""

    lines = [
        "",
        "## Code Dependencies",
        "The vulnerable code is referenced in these locations.",
        "Your fix MUST NOT break these usages. If the fix changes any",
        "function signature or export, include the necessary updates",
        "for ALL affected files.",
        "",
    ]

    for usage in usages:
        lines.append(f"### {usage['file']}:{usage.get('line', '?')}")
        lines.append(f"Symbol: `{usage['symbol']}` ({usage.get('usage_type', 'unknown')})")
        lines.append(f"```\n{usage['context']}\n```")
        lines.append("")

    return "\n".join(lines)
```

#### 3-3. Multi-File Fix 응답 포맷 확장

현재 AI 응답은 단일 `before_code` / `after_code`쌍이다. 의존 관계가 있으면 여러 파일을 수정해야 할 수 있으므로:

```python
# 확장된 AI 응답 포맷
REPO_SYSTEM_PROMPT_V2 = """...

You MUST respond in the following JSON format:
{
  "description": "Vulnerability description",
  "impact": "Impact scope",
  "category": "...",
  "primary_fix": {
    "file_path": "path/to/vulnerable/file.js",
    "before_code": "vulnerable code",
    "after_code": "fixed code"
  },
  "secondary_fixes": [
    {
      "file_path": "path/to/caller.js",
      "before_code": "old calling code",
      "after_code": "updated calling code",
      "reason": "Updated function signature to match primary fix"
    }
  ],
  "fix_steps": ["Step 1", ...],
  "fix_complexity": "simple | moderate | complex",
  "breaking_changes": ["Description of any breaking change if applicable"],
  "references": [...]
}

If the fix does NOT affect other files, leave secondary_fixes as an empty array.
"""
```

#### 3-4. DB 스키마 확장

```sql
-- 기존 repo_vulnerabilities에 추가
ALTER TABLE repo_vulnerabilities ADD COLUMN secondary_fixes JSONB DEFAULT '[]';
-- [{ "file_path": "...", "before_code": "...", "after_code": "...", "reason": "..." }]

ALTER TABLE repo_vulnerabilities ADD COLUMN breaking_changes JSONB DEFAULT '[]';
-- ["Changed function signature of validateInput()"]

ALTER TABLE repo_vulnerabilities ADD COLUMN affected_files JSONB DEFAULT '[]';
-- ["src/utils.js", "src/routes/api.js"]
```

#### 3-5. PR 생성 로직 확장

`github.py`의 PR 생성에서 `secondary_fixes`도 함께 적용:

```python
# 기존: vulnerability별로 1개 파일만 수정
# 확장: primary_fix + secondary_fixes 모두 적용

for vuln in vulnerabilities:
    # Primary fix
    primary = vuln.get("primary_fix") or {
        "file_path": vuln["file_path"],
        "before_code": vuln["before_code"],
        "after_code": vuln["after_code"],
    }
    fixes_by_file[primary["file_path"]].append(primary)

    # Secondary fixes (연쇄 수정)
    for secondary in vuln.get("secondary_fixes", []):
        fixes_by_file[secondary["file_path"]].append(secondary)
```

#### 3-6. 기대 효과

- 함수 시그니처 변경 시 호출부도 함께 수정
- "이 수정은 다른 5개 파일에 영향을 줍니다" 경고 가능
- Multi-file PR로 일관된 수정 적용

---

### Phase 4: 일괄 일관성 분석 (2주)

**목표**: 같은 유형의 취약점이 여러 곳에 있을 때, 하나의 전략으로 일관되게 수정

#### 4-1. 취약점 그룹화

```python
class VulnerabilityGrouper:
    """같은 패턴의 취약점들을 그룹화"""

    def group(self, vulnerabilities: list[dict]) -> list[dict]:
        groups = {}
        for vuln in vulnerabilities:
            # 그룹 키: 패턴 + 취약점 유형
            group_key = f"{vuln.get('vuln_type')}:{vuln.get('pattern_id') or vuln.get('name')}"
            if group_key not in groups:
                groups[group_key] = {
                    "pattern": group_key,
                    "name": vuln.get("name"),
                    "vuln_type": vuln.get("vuln_type"),
                    "severity": vuln.get("severity"),
                    "instances": [],
                }
            groups[group_key]["instances"].append({
                "file_path": vuln.get("file_path"),
                "line_number": vuln.get("line_number"),
                "code_snippet": vuln.get("code_snippet"),
                "id": vuln.get("id"),
            })

        return list(groups.values())
```

#### 4-2. 그룹 단위 분석

같은 패턴의 취약점이 3개 이상이면, 개별 분석 대신 **그룹 분석**:

```python
async def analyze_vulnerability_group(self, group: dict, profile: dict) -> dict:
    """같은 유형의 취약점 그룹을 한 번에 분석"""
    prompt = f"""
    The following {len(group['instances'])} locations have the same vulnerability:
    **Pattern**: {group['name']} ({group['vuln_type']})
    **Severity**: {group['severity']}

    Locations:
    """
    for i, inst in enumerate(group["instances"][:10], 1):  # 최대 10개
        prompt += f"\n### Location {i}: {inst['file_path']}:{inst['line_number']}\n"
        prompt += f"```\n{inst['code_snippet']}\n```\n"

    prompt += """
    Provide ONE consistent fix strategy that applies to ALL locations.
    The fix must use the same pattern/approach everywhere for consistency.
    Return a JSON with:
    - "strategy": description of the overall fix approach
    - "fixes": array of { "file_path", "before_code", "after_code" } for each location
    """

    # Claude API 호출...
```

#### 4-3. 기대 효과

- `eval()` 사용이 10곳 → 전부 `Number()`로 통일 (현재는 어떤 건 `Number()`, 어떤 건 `parseInt()`, 어떤 건 커스텀 validator)
- API 호출 횟수 절감 (10개 개별 → 1개 그룹 분석)
- 사용자가 PR 리뷰 시 일관성 있는 패턴을 볼 수 있음

---

### Phase 5: 수정 검증 파이프라인 (3주)

**목표**: AI가 제안한 수정이 실제로 빌드를 깨뜨리지 않는지 검증

#### 5-1. 경량 검증 (Phase 5a)

PR 생성 전에 기본적인 정적 검증:

```python
class FixVerifier:
    """AI 수정 코드의 기본 검증"""

    async def verify(self, repo_path: str, fixes: list[dict]) -> dict:
        results = {
            "syntax_valid": True,
            "imports_resolved": True,
            "issues": [],
        }

        for fix in fixes:
            file_path = os.path.join(repo_path, fix["file_path"])

            # 1. 수정 적용
            original = open(file_path).read()
            modified = original.replace(fix["before_code"], fix["after_code"])

            # 2. 구문 검증
            ext = os.path.splitext(file_path)[1]
            if ext in (".js", ".ts", ".jsx", ".tsx"):
                syntax_ok = await self._check_js_syntax(modified, file_path)
            elif ext == ".py":
                syntax_ok = await self._check_py_syntax(modified)
            else:
                syntax_ok = True  # 검증 불가한 언어는 통과

            if not syntax_ok:
                results["syntax_valid"] = False
                results["issues"].append(f"Syntax error in {fix['file_path']}")

            # 3. 원복
            # (실제로는 임시 파일에서 검증)

        return results

    async def _check_js_syntax(self, code: str, file_path: str) -> bool:
        """Node.js로 간단한 구문 검증"""
        try:
            proc = await asyncio.create_subprocess_exec(
                "node", "--check", "--input-type=module",
                stdin=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            _, stderr = await asyncio.wait_for(
                proc.communicate(code.encode()), timeout=5
            )
            return proc.returncode == 0
        except Exception:
            return True  # 검증 실패 시 통과 처리 (false negative보단 나음)

    async def _check_py_syntax(self, code: str) -> bool:
        """Python AST로 구문 검증"""
        try:
            import ast
            ast.parse(code)
            return True
        except SyntaxError:
            return False
```

#### 5-2. 풀 빌드 검증 (Phase 5b, 장기)

GitHub Actions를 활용한 CI 검증:

```yaml
# .github/workflows/trust-fix-verify.yml
# Trust가 PR 생성 시 이 workflow를 트리거
name: Trust Fix Verification
on:
  pull_request:
    branches: [main]
    # Trust가 만든 브랜치만
    paths: ['trust-security/fix-*']

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install dependencies
        run: npm ci  # or pip install -r requirements.txt
      - name: Build check
        run: npm run build  # or python -m py_compile
      - name: Test check
        run: npm test  # or pytest
```

PR 설명에 "CI 결과를 확인한 후 Merge하세요" 안내를 추가하고, 향후 CI 결과를 Trust 대시보드에 표시.

#### 5-3. 검증 결과 반영

```python
# PR 생성 응답에 검증 결과 포함
return {
    "pr_url": pr_url,
    "pr_number": pr_number,
    "files_changed": len(files_changed),
    "vulnerabilities_fixed": len(vulns_fixed),
    "verification": {
        "syntax_check": "passed",       # passed | failed | skipped
        "build_check": "pending",        # CI가 아직 안 돌았으면 pending
        "issues": [],
    },
    "confidence": "high",  # high | medium | low
    # high: 파일 전문 + 의존관계 분석 + 구문 검증 통과
    # medium: 파일 전문 분석만
    # low: 스니펫만으로 분석 (기존 방식)
}
```

---

### Phase 6: SCA 심층 분석 (2주)

**목표**: 패키지 업그레이드 시 breaking change를 사전에 파악

#### 6-1. Breaking Change 감지

```python
class SCAAnalyzer:
    """SCA 취약점의 업그레이드 영향도 분석"""

    async def analyze_upgrade_impact(
        self, repo_path: str, package_name: str,
        current_version: str, target_version: str
    ) -> dict:
        # 1. 실제 사용 패턴 수집
        usage_files = await self._find_package_usage(repo_path, package_name)

        # 2. 메이저 버전 변경 여부
        is_major = self._is_major_upgrade(current_version, target_version)

        # 3. Changelog / Migration Guide 확인 (npm info)
        changelog = await self._get_changelog_summary(package_name, current_version, target_version)

        return {
            "package": package_name,
            "current": current_version,
            "target": target_version,
            "is_major_upgrade": is_major,
            "usage_count": len(usage_files),
            "usage_files": usage_files[:5],
            "breaking_changes": changelog.get("breaking", []),
            "migration_notes": changelog.get("migration", ""),
            "risk_level": "high" if is_major and len(usage_files) > 3 else "low",
        }

    async def _find_package_usage(self, repo_path: str, package_name: str) -> list[str]:
        """프로젝트에서 해당 패키지를 import/require하는 파일 찾기"""
        patterns = [
            f'from ["\']{ package_name}',      # import ... from 'pkg'
            f'require\\(["\']{ package_name}',  # require('pkg')
            f'import {{ .* }} from ["\']{ package_name}',
        ]
        # grep으로 검색...
```

#### 6-2. 프롬프트에 사용 패턴 포함

```
**Package Upgrade**: lodash 4.17.15 → 4.17.21
**Usage in project** (found in 7 files):
  - src/utils/helpers.js: `import { merge, cloneDeep } from 'lodash'`
  - src/api/transform.js: `const _ = require('lodash')`
  - ...

This is a PATCH upgrade with no breaking changes.
Your fix should ONLY update the version in package.json.
```

---

## 4. 실행 우선순위 & 타임라인

```
Phase 0: 측정 기반 구축        ████                          (1주)
Phase 1: 파일 레벨 컨텍스트    ████████                      (2주)  ← 가장 ROI 높음
Phase 2: 프로젝트 메타 컨텍스트 ████████                      (2주)
Phase 3: 의존 관계 분석        ████████████                  (3주)  ← 가장 기술적 도전
Phase 4: 일괄 일관성 분석      ████████                      (2주)
Phase 5: 수정 검증 파이프라인   ████████████                  (3주)
Phase 6: SCA 심층 분석         ████████                      (2주)
                              ─────────────────────────────
                              총 약 15주 (Phase 0-6 순차 진행)
```

### 권장 실행 순서

1. **Phase 0 → Phase 1** (즉시 시작): 가장 적은 비용으로 가장 큰 개선. 파일 전문을 보여주기만 해도 `before_code` 정확도가 획기적으로 올라감.
2. **Phase 2** (Phase 1 완료 후): 프레임워크 인식은 수정 코드 품질에 직접 영향.
3. **Phase 0의 데이터를 보고** Phase 3~6 우선순위 재조정.
   - PR 매칭 실패가 주 문제면 → Phase 3 (의존 관계) 우선
   - 빌드 실패가 주 문제면 → Phase 5 (검증) 우선
   - SCA 실패가 주 문제면 → Phase 6 우선
   - 일관성 불만이면 → Phase 4 우선

---

## 5. 기술적 고려사항

### 토큰 비용 관리

파일 전문 + 프로젝트 프로필 + 의존 관계를 모두 프롬프트에 넣으면 토큰이 크게 증가한다:

| 단계 | 예상 입력 토큰 (건당) | 현재 대비 |
|------|---------------------|----------|
| 현재 (스니펫) | ~500 | 1x |
| Phase 1 (파일 전문) | ~3,000 | 6x |
| Phase 2 (+프로필) | ~3,500 | 7x |
| Phase 3 (+의존관계) | ~5,000 | 10x |

**비용 최적화 전략**:

1. **파일 크기 제한**: 100KB 이상 파일은 취약 라인 중심 ±100줄로 자르기
2. **프로필 캐싱**: 같은 레포의 프로필은 스캔 간 재사용
3. **단계적 분석**: 먼저 Phase 1 수준으로 분석 → `fix_complexity: complex`인 것만 Phase 3 수준으로 재분석
4. **Haiku 사전 분류**: 취약점의 복잡도를 Haiku로 먼저 판별 → 복잡한 것만 Sonnet으로 심층 분석
5. **그룹 분석** (Phase 4): 같은 패턴 10개를 1번에 분석하면 API 호출 90% 절감

### 스캔 시간 영향

추가 분석 단계가 스캔 시간을 늘릴 수 있다:

- Phase 1 (파일 읽기): +무시할 수준 (이미 로컬 디스크에 있음)
- Phase 2 (프로필 수집): +2~5초
- Phase 3 (grep 검색): +5~15초
- Phase 4 (그룹 분석): 오히려 API 호출 수 줄어 시간 절감 가능

**대응**: 스캔과 AI 분석을 분리. 스캔은 빠르게 완료 → AI 분석은 비동기로 진행 → 프론트에서 "분석 중..." 표시 (이미 이 패턴 사용 중).

### MCP 연동

각 Phase의 결과물은 MCP `get_fix_plan` 도구에도 반영:

```python
# Phase 3 이후 get_fix_plan 응답 예시
"""
### Fix 1: src/routes/api.js:32
Type: SAST | Severity: HIGH | eval() usage
Confidence: HIGH (file-level + dependency analysis)

Primary Fix:
  Replace: const result = eval(userInput)
  With:    const result = Number(userInput)

Secondary Fix (affected file):
  File: src/utils/calculator.js:15
  Replace: return eval(expression)
  With:    return Number(expression)

Breaking Changes: None detected
"""
```

---

## 6. 성공 기준

각 Phase 완료 시 측정할 KPI:

| Phase | 핵심 KPI | 목표 |
|-------|---------|------|
| 0 | 측정 인프라 가동 | PR merge/close 추적 시작 |
| 1 | PR 코드 매칭 성공률 | 50% → 80% |
| 2 | 코드 스타일 일치율 (사용자 피드백) | 👍 비율 60%+ |
| 3 | Multi-file fix PR 생성 가능 | 대상 취약점의 30%+ |
| 4 | 같은 패턴 일관성 (수동 검증) | 90%+ |
| 5 | 구문 검증 통과율 | 95%+ |
| 6 | SCA 업그레이드 성공률 | 85%+ |
