# Context-Aware Auto-Fix 인수인계 문서

> 작성일: 2026-03-03
> 작성자: Claude Opus 4.6 (AI)
> 프로젝트: Trust Security Scanner

---

## 1. 완료된 작업

### Phase 0: 측정 기반 구축

| 항목 | 파일 | 상태 |
|------|------|------|
| fix_quality_metrics 테이블 | Supabase migration | 완료 (RLS 적용) |
| 메트릭 CRUD | `backend/app/services/supabase_client.py` | 완료 |
| 코드 매칭 전략 추적 | `backend/app/api/routes/github.py` | 완료 |
| GitHub Webhook (PR merge/close) | `backend/app/api/routes/github_webhook.py` | 완료 |
| Webhook 자동 등록 | `backend/app/services/github_service.py` | 완료 |
| 피드백 버튼 (FE) | `components/trust/dashboard/CreateFixPRModal.tsx` | 완료 |
| 피드백 API | `lib/api.ts` + `github.py` | 완료 |

### Phase 1: 파일 레벨 컨텍스트

| 항목 | 파일 | 상태 |
|------|------|------|
| file_content enrichment | `backend/app/services/repo_scanner.py` | 완료 |
| AI 프롬프트에 파일 전문 포함 | `backend/app/services/claude_analyzer.py` | 완료 |
| 백그라운드 자동 분석 (Pro only) | `backend/app/api/routes/repo_scan.py` | 완료 |

---

## 2. 현재 매칭률 데이터

| 레포 | 매칭률 | exact | whitespace | line_by_line | failed |
|------|--------|-------|------------|-------------|--------|
| expressjs/express (Phase 0) | 60% | 3 | 1 | 2 | 4 |
| expressjs/express (Phase 1) | 70% | 5 | 0 | 2 | 3 |
| OWASP/NodeGoat | 41% | 14 | 0 | 0 | 20 |

**목표: 80%+**

---

## 3. 미해결 문제 (우선순위 순)

### 3-1. SCA (package.json) 매칭 실패 — 최우선

**현상**: NodeGoat에서 failed 20건 중 다수가 SCA(package.json) 취약점

**원인**: AI가 before_code를 아래처럼 생성함:
```json
{"dependencies": {"marked": "0.3.5"}}
```
하지만 `_apply_package_json_fix()`는 실제 package.json에서 해당 패키지+버전 조합을 regex로 찾는 방식. AI가 생성한 JSON 구조와 실제 파일 구조가 달라서 파싱 실패.

**해결 방향**:
- `_apply_package_json_fix()` 개선: AI가 생성한 JSON에서 패키지명+버전만 추출 → 실제 파일에서 해당 패키지의 버전만 교체
- 또는 AI 프롬프트에서 SCA 취약점은 `"패키지명": "이전버전"` → `"패키지명": "수정버전"` 형태로만 생성하도록 강제

**관련 파일**: `backend/app/api/routes/github.py` (112~153줄 `_apply_package_json_fix`)

### 3-2. AI가 실제 코드 대신 예시 코드를 생성

**현상**: SAST 취약점에서 before_code가 `"// Example of vulnerable code pattern:\nconst userInput = ..."`처럼 일반적인 예시로 채워짐

**원인**: file_content가 전달되었음에도 AI가 파일 내용을 무시하고 일반적인 패턴을 생성

**해결 방향**:
- `claude_analyzer.py`의 `REPO_SYSTEM_PROMPT` 강화:
  - "before_code는 반드시 제공된 파일 내용에서 그대로 복사해야 한다"
  - "예시 코드를 생성하지 마라"
  - few-shot 예시 추가
- temperature 낮추기 (현재 미설정 → 0으로 설정)

**관련 파일**: `backend/app/services/claude_analyzer.py` (`REPO_SYSTEM_PROMPT`, `_build_repo_analysis_prompt`)

### 3-3. Secret 취약점의 파일 경로 문제

**현상**: file_path가 `/tmp/trust_repo_xxx/...` 형태로 남아있어 PR 생성 시 파일을 못 찾음

**원인**: `_normalize_file_path()`가 일부 경로를 정규화하지 못함

**해결 방향**: `repo_scanner.py`의 `_enrich_with_file_content()`에서 file_path 정규화를 먼저 수행하거나, `_normalize_file_path()` 정규식 패턴 확장

**관련 파일**: `backend/app/api/routes/github.py` (104~109줄 `_normalize_file_path`)

### 3-4. line_by_line 매칭 전략 개선

**현상**: exact 실패 → whitespace 실패 → line_by_line도 실패하는 케이스 다수

**원인**: line_by_line은 "가장 긴 줄"을 키로 찾는데, 짧은 코드 블록이나 공통 패턴이 많은 파일에서는 잘못된 위치를 매칭할 수 있음

**해결 방향**: fuzzy matching (difflib.SequenceMatcher) 도입 검토

---

## 4. 아키텍처 주의사항

### Pro 게이팅

```
백그라운드 자동 AI 분석: Pro only (repo_scan.py 591~597줄)
수동 AI 분석 엔드포인트: Free 2개, Pro 무제한 (repo_scan.py 330~340줄)
Fix PR 생성: Pro only (github.py 245줄)
Fix Prompt 생성: Pro only (repo_scan.py 395~400줄)
```

새 기능 추가 시 반드시 Pro 게이팅 여부를 확인할 것.

### file_content 수명

```
repo_scanner.run()
  → _enrich_with_file_content()  # 여기서 파일 읽음
  → finally: shutil.rmtree()     # 여기서 레포 삭제

repo_scan.py run_repo_scan_background()
  → scanner.run() 반환 후 results["vulnerabilities"]에 file_content 있음
  → DB 저장 (file_content 제외됨)
  → Pro면 AI 분석 실행 (file_content 메모리에서 사용)
  → 함수 종료 → file_content GC
```

file_content는 DB에 저장되지 않음. AI 분석은 반드시 같은 백그라운드 태스크 내에서 실행해야 함.

### Webhook 흐름

```
Fix PR 생성 (github.py)
  → gh.ensure_repo_webhook() → 레포에 webhook 등록
  → GitHub이 PR 이벤트 발생 시 POST /webhooks/github 호출
  → github_webhook.py → trust-security/fix-* 브랜치만 필터
  → fix_quality_metrics 테이블 업데이트 (pr_merged / pr_closed_without_merge)
```

---

## 5. DB 스키마

### fix_quality_metrics

```sql
CREATE TABLE fix_quality_metrics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    scan_id TEXT NOT NULL,
    vulnerability_id UUID,
    code_match_strategy TEXT,      -- exact / whitespace / line_by_line / failed
    code_match_success BOOLEAN DEFAULT false,
    pr_number INTEGER,
    pr_repo TEXT,
    pr_merged BOOLEAN DEFAULT false,
    pr_closed_without_merge BOOLEAN DEFAULT false,
    user_feedback TEXT,            -- positive / negative
    context_level TEXT,            -- file / snippet
    created_at TIMESTAMPTZ DEFAULT now()
);
-- RLS 활성화됨, service_role만 접근 가능
```

### 측정 쿼리 예시

```sql
-- 전체 매칭률
SELECT
  COUNT(*) as total,
  SUM(CASE WHEN code_match_success THEN 1 ELSE 0 END) as success,
  ROUND(AVG(CASE WHEN code_match_success THEN 1.0 ELSE 0.0 END) * 100, 1) as match_rate
FROM fix_quality_metrics;

-- 전략별 성공률
SELECT code_match_strategy, COUNT(*),
       ROUND(AVG(CASE WHEN pr_merged THEN 1.0 ELSE 0.0 END) * 100, 1) as merge_rate
FROM fix_quality_metrics
GROUP BY code_match_strategy;

-- 레포별 매칭률
SELECT pr_repo, COUNT(*),
       ROUND(AVG(CASE WHEN code_match_success THEN 1.0 ELSE 0.0 END) * 100, 1) as match_rate
FROM fix_quality_metrics
GROUP BY pr_repo;
```

---

## 6. 수정된 파일 목록

| 파일 | 변경 내용 |
|------|-----------|
| `backend/app/config.py` | `github_webhook_secret` 필드 추가 |
| `backend/app/main.py` | webhook 라우터 등록 |
| `backend/app/api/routes/github.py` | 매칭 전략 추적, webhook 자동 등록, 피드백 엔드포인트 |
| `backend/app/api/routes/github_webhook.py` | 신규 — GitHub webhook 수신 |
| `backend/app/api/routes/repo_scan.py` | 백그라운드 AI 분석 (Pro only) |
| `backend/app/services/claude_analyzer.py` | 프롬프트/캐시키/토큰 변경 |
| `backend/app/services/github_service.py` | `ensure_repo_webhook()` 추가 |
| `backend/app/services/repo_scanner.py` | `_enrich_with_file_content()`, `_detect_language()` 추가 |
| `backend/app/services/supabase_client.py` | 메트릭 CRUD 3개 추가 |
| `components/trust/dashboard/CreateFixPRModal.tsx` | 피드백 버튼 |
| `lib/api.ts` | `submitFixFeedback()` |

---

## 7. 다음 단계 제안

1. **SCA 매칭 개선** (3-1) — 매칭률 가장 큰 폭으로 올릴 수 있음
2. **AI 프롬프트 강화** (3-2) — before_code 정확도 향상
3. **False positive 필터링** — AI가 file_content를 보고 "이건 실제로 안전함" 판별 (신규 기능)
4. **매칭률 대시보드** — fix_quality_metrics 데이터를 Admin 페이지에서 시각화
