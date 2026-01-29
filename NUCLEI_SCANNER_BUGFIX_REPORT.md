# Nuclei Scanner 버그 리포트

**작성일**: 2026-01-29
**대상 파일**: `backend/app/services/nuclei_scanner.py`
**증상**: testphp.vulnweb.com 스캔 시 취약점 0건, 100점으로 표시됨

---

## 1. 문제 요약

| 항목 | 기대값 | 실제값 |
|------|--------|--------|
| 탐지 취약점 | 20건 | 0건 또는 20건(info만) |
| 보안 점수 | 80점 이하 | **100점** |
| 등급 | B 이하 | **A** |

---

## 2. 원인 분석

### 핵심 문제 1: 점수 계산 로직 (Critical)

**파일**: `backend/app/services/nuclei_scanner.py` (221-284번 라인)

```python
def calculate_score(vulnerabilities: list[dict]) -> tuple[int, str]:
    score = 100

    # ... (중략)

    # Apply deductions with caps
    score -= min(severity_counts["critical"] * 25, 50)
    score -= min(severity_counts["high"] * 15, 30)
    score -= min(severity_counts["medium"] * 5, 15)
    score -= min(severity_counts["low"] * 2, 6)
    # Info doesn't affect score  ← 문제!!
```

**문제점**:
- `info` 레벨 취약점은 점수에 **전혀 영향을 주지 않음**
- testphp.vulnweb.com에서 탐지되는 20건 취약점이 **모두 info 레벨**
- 결과: 20건 탐지해도 점수는 100점 그대로

**실제 탐지된 취약점 (모두 info):**
| 취약점 | 심각도 | 설명 |
|--------|--------|------|
| php-eol | info | PHP 5.6.40 지원 종료 버전 |
| nginx-eol | info | Nginx 1.19.0 지원 종료 버전 |
| http-missing-security-headers (11건) | info | CSP, HSTS 등 보안 헤더 누락 |
| idea-folder-exposure | info | .idea 폴더 외부 노출 |
| waf-detect | info | WAF 탐지 |
| tech-detect (3건) | info | PHP, Nginx, Dreamweaver 사용 |

---

### 핵심 문제 2: -silent 옵션 (High)

**파일**: `backend/app/services/nuclei_scanner.py` (176번 라인)

```python
def _build_command(...):
    cmd = [
        "nuclei",
        "-u", self.target_url,
        "-severity", ",".join(severity),
        "-jle", output_file,
        "-timeout", "10",
        "-rl", str(self.settings.nuclei_rate_limit),
        "-bs", "25",
        "-c", str(self.settings.nuclei_concurrency),
        "-nc",
        "-silent",  # ← 이 옵션이 문제를 일으킬 수 있음
    ]
```

**테스트 결과:**
```
테스트1 (원본: severity=critical,high, silent): 0건
테스트2 (info 포함):                           1건 (타임아웃)
테스트3 (-jle + silent):                       0건 (파일 미생성)
테스트5 (tags=tech, -v):                       8건 ✓
```

`-silent`과 `-jle` 조합에서 타임아웃 시 파일이 flush되지 않는 문제가 있을 수 있음.

---

## 3. 수정 방안

### 수정 1: 점수 계산 로직 개선

**Option A: info에 소량 감점 적용 (권장)**

```python
def calculate_score(vulnerabilities: list[dict]) -> tuple[int, str]:
    score = 100

    # Count by severity
    severity_counts = { ... }

    # Apply deductions with caps
    score -= min(severity_counts["critical"] * 25, 50)
    score -= min(severity_counts["high"] * 15, 30)
    score -= min(severity_counts["medium"] * 5, 15)
    score -= min(severity_counts["low"] * 2, 6)
    # [수정] Info도 소량 감점 (최대 -10점)
    score -= min(severity_counts["info"] * 0.5, 10)

    score = max(score, 0)
    # ...
```

**Option B: 특정 info 취약점만 감점**

EOL 버전, 보안 헤더 누락 등 실제 위험한 info는 감점:

```python
HIGH_RISK_INFO_TEMPLATES = [
    "php-eol", "nginx-eol", "apache-eol",  # EOL 버전
    "http-missing-security-headers",        # 보안 헤더 누락
    "idea-folder-exposure",                 # 민감 정보 노출
    "git-config",                           # .git 노출
]

def calculate_score(vulnerabilities: list[dict]) -> tuple[int, str]:
    score = 100

    for vuln in vulnerabilities:
        severity = vuln.get("severity", "info").lower()
        template_id = vuln.get("template_id", "")

        if severity == "critical":
            score -= 25
        elif severity == "high":
            score -= 15
        elif severity == "medium":
            score -= 5
        elif severity == "low":
            score -= 2
        elif severity == "info":
            # 고위험 info만 감점
            if any(t in template_id for t in HIGH_RISK_INFO_TEMPLATES):
                score -= 1

    # Cap 적용
    score = max(score, 0)
    # ...
```

---

### 수정 2: -silent 옵션 제거 또는 -stats 추가

```python
def _build_command(...):
    cmd = [
        "nuclei",
        "-u", self.target_url,
        "-severity", ",".join(severity),
        "-jle", output_file,
        "-timeout", "10",
        "-rl", str(self.settings.nuclei_rate_limit),
        "-bs", "25",
        "-c", str(self.settings.nuclei_concurrency),
        "-nc",
        # "-silent",  # [수정] 제거
        "-stats",     # [추가] 진행 상황 표시
    ]
```

또는 async 모드가 필요하면:

```python
cmd = [
    ...
    "-silent",
    "-stats-interval", "5",  # 5초마다 통계 출력
]
```

---

### 수정 3: 타임아웃 처리 개선

```python
async def run_scan(...):
    try:
        # ... 스캔 실행 ...

        # [추가] 타임아웃 시에도 부분 결과 저장
    except asyncio.TimeoutError:
        process.kill()
        # 부분 결과라도 파싱 시도
        if output_file.exists() and output_file.stat().st_size > 0:
            self._findings = self._parse_results(output_file)
```

---

## 4. 검증 방법

### 로컬 테스트

```bash
# 1. 수정된 스캐너로 테스트
cd /Users/jaden/Documents/해커톤/2026빌더톤
python3 vibe_security_scanner_fixed.py --mode quick

# 기대 결과:
# - 탐지: 20건
# - 모두 info 레벨
```

### API 테스트

```bash
# 2. 백엔드 API 테스트
curl -X POST http://localhost:8000/api/scan \
  -H "Content-Type: application/json" \
  -d '{"target_url": "http://testphp.vulnweb.com", "scan_mode": "quick"}'

# 응답 확인 후 scan_id로 결과 조회
curl http://localhost:8000/api/scan/{scan_id}

# 기대 결과:
# - vulnerabilities: 20건
# - score: 90점 이하 (info 감점 적용 시)
```

---

## 5. 참고 파일

| 파일 | 설명 |
|------|------|
| `vibe_security_scanner_fixed.py` | 정상 작동하는 스캐너 (루트 디렉토리) |
| `nuclei_test.py` | 옵션 조합별 테스트 스크립트 |
| `security_scan/scan_quick_*.jsonl` | 실제 스캔 결과 샘플 |

### 정상 작동 확인된 명령어

```bash
nuclei -u http://testphp.vulnweb.com \
  -severity info,low,medium,high,critical \
  -jle output.jsonl \
  -timeout 10 \
  -rl 150 \
  -bs 25 \
  -c 25 \
  -stats \
  -nc \
  -tags tech,exposure,misconfig,cve

# 결과: 20건 탐지, 2분 소요
```

---

## 6. 요약

| 문제 | 원인 | 해결책 | 우선순위 |
|------|------|--------|----------|
| 100점 표시 | info 취약점 미감점 | `calculate_score()` 수정 | **Critical** |
| 0건 탐지 | -silent + 타임아웃 | -silent 제거 또는 -stats 추가 | High |
| 부분 결과 손실 | 타임아웃 처리 미흡 | 예외 처리 보강 | Medium |

**핵심**: `calculate_score()` 함수에서 info 레벨 취약점에 감점을 적용하면 즉시 해결됩니다.
