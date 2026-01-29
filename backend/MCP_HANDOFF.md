# Trust MCP 서버 - 다음 작업자를 위한 핸드오프 문서

## 현재 상황

### 파일 구조 문제
```
backend/
├── trust_mcp/server.py      # stdio 버전 (로컬 실행용) - 사용 안 함
└── app/api/routes/mcp.py    # HTTP/SSE 버전 (Cloud Run) - 실제 배포됨 ⭐
```

**두 파일이 분리되어 있고 기능이 다름.** `trust_mcp/server.py`는 사실상 죽은 코드.

### 현재 배포된 MCP 서버 (`backend/app/api/routes/mcp.py`)

| 도구 | 현재 구현 | 문제점 |
|------|-----------|--------|
| `scan_url` | 백엔드 API 호출 → Nuclei 스캔 시작 | scan_id만 반환, 완료 대기 없음 |
| `get_scan_result` | scan_id로 결과 조회 | 반복 호출 필요, 프로그레스 없음 |
| `check_secrets` | **정규식 패턴 매칭** | Gitleaks 미사용 |
| `analyze_code_security` | **정규식 패턴 매칭** | Semgrep/Nuclei 미사용 |
| `get_fix_suggestion` | 하드코딩된 제안 | AI 분석 없음 |

### 배포 정보

- **URL**: `https://trust-backend-knnd76vaqq-du.a.run.app`
- **MCP 엔드포인트**: `/mcp/sse` (SSE 트랜스포트)
- **CI/CD**: GitHub Actions → Cloud Run 자동 배포
- **설정 방법**:
```json
{
  "mcpServers": {
    "trust-security": {
      "type": "sse",
      "url": "https://trust-backend-knnd76vaqq-du.a.run.app/mcp/sse"
    }
  }
}
```

---

## 필요한 작업

### 1. 코드 분석에 실제 보안 도구 통합

**현재**: 정규식 패턴 매칭만 사용
**목표**: Nuclei 또는 Gitleaks 활용

#### 옵션 A: Gitleaks 통합 (시크릿 검출)
```python
# 백엔드에서 Gitleaks 실행
# Dockerfile에 Gitleaks 설치 필요
subprocess.run(["gitleaks", "detect", "--source", temp_file, "--report-format", "json"])
```

#### 옵션 B: Nuclei 코드 스캔 템플릿 활용
- Nuclei에 `code/` 템플릿 카테고리 존재
- 현재 URL 스캔에만 사용 중, 코드 스캔으로 확장 가능

### 2. 프로그레스 바 / 스캔 완료 대기 기능

**현재 문제**:
- `scan_url` 호출 → scan_id 반환 → Claude가 `get_scan_result` 반복 호출
- 메시지가 계속 반복됨

**해결 방법**:
`scan_url`에서 내부적으로 폴링하고 완료 시 결과 반환

```python
@mcp_server.tool()
async def scan_url(url: str, mode: str = "quick") -> str:
    # 1. 스캔 시작
    scan_id = await start_scan(url, mode)

    # 2. 완료까지 대기 (내부 폴링)
    max_wait = 180  # 3분
    elapsed = 0
    while elapsed < max_wait:
        result = await check_scan_status(scan_id)
        if result["status"] == "completed":
            return format_results(result)
        await asyncio.sleep(5)
        elapsed += 5

    # 3. 타임아웃 시 scan_id 반환
    return f"스캔 진행 중. scan_id: {scan_id}"
```

**SSE에서 프로그레스 표시**: MCP 프로토콜의 `notifications/progress` 활용 가능 (클라이언트 지원 확인 필요)

### 3. 파일 통합/정리

**삭제 또는 통합 필요**:
- `backend/trust_mcp/server.py` - stdio 버전, 현재 미사용
- `.mcp.json` (프로젝트 루트) - 로컬 테스트용 설정

**메인 파일**:
- `backend/app/api/routes/mcp.py` - 이 파일만 유지/개선

### 4. 미완료 체크리스트

- [ ] `check_secrets`: Gitleaks 통합
- [ ] `analyze_code_security`: Semgrep 또는 Nuclei code 템플릿 통합
- [ ] `scan_url`: 완료 대기 + 프로그레스 기능
- [ ] `get_fix_suggestion`: Claude API 연동하여 실제 AI 분석
- [ ] 불필요한 `trust_mcp/server.py` 파일 정리
- [ ] Supabase MCP처럼 `type: "http"` (Streamable HTTP) 지원 검토
  - 현재 SSE만 지원, lifespan 문제로 Streamable HTTP 실패했음

### 5. 문서 업데이트 (작업 완료 후 필수)

모든 MCP 관련 작업 완료 후, 아래 문서들의 변경사항 반영 필요:

- [ ] `README.md` - MCP 설치 방법, 사용법 업데이트
- [ ] `components/trust/mcp-view.tsx` - 프론트엔드 MCP 안내 페이지 (설치 코드, 설명 등)
- [ ] `backend/app/api/routes/mcp.py` 내 `/mcp-info` 엔드포인트 응답 업데이트
- [ ] `.mcp.json` - 로컬 테스트용 설정 (필요시 정리 또는 삭제)
- [ ] MCP 설정 예시 코드 (type: "sse" vs "http" 등)
- [ ] API 문서 (새로운 도구나 파라미터 추가 시)

**주의**: 현재 `type: "sse"`로 안내하고 있음. Streamable HTTP 지원 시 문서 전체 수정 필요.

---

## 참고: 현재 코드 위치

```
backend/app/api/routes/mcp.py:106  # scan_url 도구
backend/app/api/routes/mcp.py:138  # check_secrets 도구
backend/app/api/routes/mcp.py:161  # analyze_code_security 도구
backend/app/api/routes/mcp.py:186  # get_scan_result 도구
backend/app/api/routes/mcp.py:235  # get_fix_suggestion 도구
backend/app/api/routes/mcp.py:70   # SECRET_PATTERNS (정규식)
backend/app/api/routes/mcp.py:46   # SECURITY_PATTERNS (정규식)
```

---

## 테스트 방법

```bash
# SSE 엔드포인트 테스트
curl -N https://trust-backend-knnd76vaqq-du.a.run.app/mcp/sse

# MCP 정보 확인
curl https://trust-backend-knnd76vaqq-du.a.run.app/mcp-info
```

---

## 관련 파일 목록

| 파일 | 설명 |
|------|------|
| `backend/app/api/routes/mcp.py` | MCP 서버 메인 코드 (HTTP/SSE) |
| `backend/app/main.py` | FastAPI 앱, MCP 마운트 |
| `backend/trust_mcp/server.py` | stdio 버전 (미사용, 정리 필요) |
| `backend/Dockerfile` | Cloud Run 배포용 |
| `.github/workflows/deploy-backend.yml` | CI/CD 파이프라인 |

---

*작성일: 2026-01-30*
