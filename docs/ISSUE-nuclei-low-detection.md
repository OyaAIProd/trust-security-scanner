# Issue: Nuclei 탐지율 부족으로 testphp.vulnweb.com이 91점(A) 받는 문제

## 현상

`testphp.vulnweb.com`은 Acunetix의 **의도적으로 취약한 테스트 사이트**로 SQLi, XSS, LFI, RCE 등이 가득하지만, Trust 스캔 결과 **91/100 (Grade A)** 를 받음.

### 실제 스캔 결과 (2026-02-21)

| # | Severity | Template ID | Name |
|---|----------|------------|------|
| 1 | medium | http-missing-security-headers | HTTP Missing Security Headers |
| 2 | low | nginx-eol | Nginx End-of-Life |
| 3 | low | php-eol | PHP End-of-Life |
| 4 | low | idea-folder-exposure | Public .idea Folder |
| 5 | info | waf-detect | WAF Detection |
| 6 | info | tech-detect | Wappalyzer Technology Detection |
| 7 | info | clientaccesspolicy | Silverlight cross-domain policy |
| 8 | info | nginx-version | Nginx version detect |
| 9 | info | php-detect | PHP Detect |

**총 9개만 탐지, SQLi/XSS/LFI/RCE 전혀 없음.**

Score Breakdown: -3 (headers) -2 (nginx-eol) -2 (php-eol) -2 (.idea) = **-9pts → 91점**

## 근본 원인

점수 계산 로직(체감 감점)은 정상 작동. **Nuclei 스캐너의 탐지 범위가 부족**한 것이 원인.

### 1. HTTP 템플릿 디렉토리만 사용

```python
# backend/app/services/nuclei_scanner.py, _build_command()
http_templates = f"{templates_dir}/http"
cmd = ["nuclei", "-u", self.target_url, "-t", http_templates, ...]
```

- `/root/nuclei-templates/http` 디렉토리만 사용
- `dast/`, `headless/` 등 실제 취약점 탐지 템플릿이 제외됨
- 이유: Cloud Run 4GB 메모리 제한으로 전체 12,000개 템플릿 로드 불가 (DAST는 소규모라 추가 가능)

### 2. 낮은 개별 요청 타임아웃

```python
cmd = [..., "-timeout", "10", ...]  # 10초
```

- Blind SQLi, Time-based injection 등은 응답 지연을 측정해야 하는데 10초면 부족할 수 있음

### 3. 보수적인 rate limit / concurrency

```python
# backend/app/config.py
nuclei_rate_limit: int = 150
nuclei_concurrency: int = 25
```

- QUICK 모드 타임아웃 300초 내에 충분한 템플릿을 실행하지 못할 수 있음

### 4. 태그 필터링 없음 (QUICK/FULL 모드)

```python
ScanMode.QUICK: {
    "tags": None,  # HTTP 템플릿 전체 → 하지만 HTTP 디렉토리만이라 DAST 없음
    "timeout": 300,
}
```

## 해결 방향

### 방안 A: DAST 태그 추가 (권장)

Nuclei의 DAST(Dynamic Application Security Testing) 템플릿을 활성화하면 SQLi, XSS, LFI 등을 실제로 테스트함.

```python
# 예시: QUICK 모드에 DAST 태그 추가
ScanMode.QUICK: {
    "severity": ["info", "low", "medium", "high", "critical"],
    "tags": None,
    "timeout": 300,
    "extra_dirs": ["dast"],  # dast 템플릿 디렉토리 추가
}
```

또는 `-t` 플래그를 여러 번 사용:
```
nuclei -u <url> -t /root/nuclei-templates/http -t /root/nuclei-templates/dast ...
```

DAST 템플릿은 수가 적어서 메모리 부담이 크지 않음.

### 방안 B: 특정 공격 태그 명시적 추가

```python
VULN_TAGS = ["sqli", "xss", "lfi", "rce", "ssrf", "injection"]
# 이미 VULN_TAGS가 정의되어 있지만 실제로 사용되지 않음
```

`_build_command()`에서 이 태그들로 추가 스캔을 실행하거나, `-tags` 옵션 활용.

### 방안 C: 2-pass 스캔

1. Pass 1: HTTP 템플릿으로 정보 수집 (현재와 동일)
2. Pass 2: DAST + 취약점 태그로 실제 공격 테스트

메모리 피크를 분산시킬 수 있음.

### 방안 D: 타임아웃/rate limit 조정

```python
"-timeout", "15",     # 10 → 15초 (blind injection 대응)
"-rl", "200",         # 150 → 200 (더 많은 템플릿 실행)
"-c", "35",           # 25 → 35
```

## 관련 파일

| 파일 | 설명 |
|------|------|
| `backend/app/services/nuclei_scanner.py` | `_build_command()` — Nuclei 명령어 생성, `SCAN_CONFIGS` — 모드별 설정 |
| `backend/app/config.py` | `nuclei_rate_limit`, `nuclei_concurrency`, `nuclei_templates_dir` |
| `backend/app/services/nuclei_scanner.py:86-135` | `NucleiScanner` 클래스, `SCAN_CONFIGS`, `VULN_TAGS` (미사용) |

## 검증 방법

1. 수정 후 Cloud Run 배포
2. `testphp.vulnweb.com` QUICK 스캔 실행
3. SQLi, XSS 등 critical/high 취약점이 탐지되는지 확인
4. 점수가 50점 이하(C~F)로 내려가는지 확인
5. Score Breakdown에 해당 취약점들의 감점이 표시되는지 확인

## 참고: 현재 점수 체계

```
Score = 100 - deductions
- Critical: base -25 × location_weight (cap -50)
- High:     base -15 × location_weight (cap -30)
- Medium:   base -5  × location_weight (cap -15)
- Low:      base -2  × location_weight (cap -6)
- Info:     INFO_SEVERITY_OVERRIDE 테이블 참조 (cap 없음)
- location_weight: min(1.0 + 0.2 × (locations - 1), 2.0)
```

testphp에서 SQLi 2개 + XSS 3개 + LFI 1개만 탐지해도:
- Critical(RCE/SQLi): -25 × 2 = -50 (cap)
- High(XSS): -15 × 3 = -30 (cap)
- → 100 - 50 - 30 - 9(기존) = **11점 (Grade F)**

점수 로직은 정상이며, **탐지만 되면 점수는 자동으로 내려감**.
