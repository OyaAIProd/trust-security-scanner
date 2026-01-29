# Trust Backend - 인수인계 문서

## 현재 상태 (2026-01-29)

### 서비스 상태
- **프론트엔드 (Vercel)**: ✅ 정상 작동
- **백엔드 API (Cloud Run)**: ⚠️ API는 정상이지만 Nuclei 스캔이 취약점을 찾지 못함

### 핵심 문제
Nuclei가 Cloud Run 환경에서 실행은 되지만 실제 스캔을 수행하지 않음:
- 템플릿 12,487개 설치 확인됨 (`nuclei -update-templates` 사용)
- 출력 파일은 생성되지만 크기가 0바이트
- stderr에 배너만 출력되고 템플릿 로딩 정보 없음

### 로컬 vs Cloud Run 비교
| 항목 | 로컬 | Cloud Run |
|------|------|-----------|
| Nuclei 버전 | v3.3.7 | v3.3.7 |
| 템플릿 수 | 12,000+ | 12,487 |
| 스캔 결과 | 86점 (취약점 탐지) | 100점 (0개 취약점) |
| stderr 출력 | 상세 로그 | 배너만 |

## 시도한 해결책들

1. **수동 템플릿 다운로드** (실패)
   - GitHub에서 nuclei-templates-main.zip 다운로드
   - `/root/nuclei-templates`에 배치
   - `-t` 플래그로 경로 지정
   - 결과: Nuclei가 템플릿 인식 안함

2. **nuclei -update-templates 사용** (부분 성공)
   - Dockerfile에서 `nuclei -update-templates` 실행
   - 템플릿 9,630개 로드 확인 (`nuclei -tl | wc -l`)
   - 결과: 템플릿은 설치됐지만 스캔 안됨

3. **출력 형식 변경** (실패)
   - `-jle` → `-jsonl -o` → `-je` 시도
   - 결과: 파일 생성되지만 0바이트

4. **태그 필터 제거** (실패)
   - `-tags tech,exposure,misconfig,cve` 제거
   - 결과: 여전히 0개 취약점

5. **디버그 모드** (부분 정보)
   - `-debug -stats` 플래그 추가
   - 결과: 배너만 출력, 상세 로그 없음

## 주요 파일들

### 백엔드 구조
```
backend/
├── app/
│   ├── main.py              # FastAPI 앱 진입점
│   ├── config.py            # 환경 변수 설정
│   ├── api/routes/
│   │   ├── scan.py          # 스캔 API 엔드포인트
│   │   ├── analyze.py       # AI 분석 엔드포인트
│   │   └── badge.py         # 뱃지 생성 엔드포인트
│   ├── services/
│   │   ├── nuclei_scanner.py # ⭐ Nuclei 스캔 로직
│   │   └── supabase_client.py # DB 연동
│   └── models/
│       └── schemas.py       # Pydantic 모델
├── Dockerfile               # Docker 빌드 설정
└── requirements.txt
```

### 핵심 코드 위치

1. **스캔 실행 로직**: `app/services/nuclei_scanner.py:75-183`
   - `run_scan()` 메서드
   - `_build_command()` 메서드 (Nuclei 명령어 구성)

2. **점수 계산 로직**: `app/services/nuclei_scanner.py:278-347`
   - `calculate_score()` 함수
   - HIGH_RISK_INFO_TEMPLATES 목록

3. **스캔 모드 설정**: `app/services/nuclei_scanner.py:29-50`
   - TECH, QUICK, FULL, CRITICAL 모드 정의

## 환경 변수 (Cloud Run)
```
NUCLEI_TEMPLATES_DIR=/root/nuclei-templates
SUPABASE_URL=https://sdqhirgvqplcdjmgbjxj.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbG...
SUPABASE_ANON_KEY=eyJhbG...
CLAUDE_API_KEY=sk-ant-api03-...
```

## 다음 단계 제안

### 우선순위 1: Nuclei 실행 문제 해결
1. **컨테이너 내부에서 직접 테스트**
   ```bash
   # Cloud Run에 SSH 접속하여 직접 Nuclei 실행
   nuclei -u http://testphp.vulnweb.com -debug
   ```

2. **다른 Nuclei 버전 시도**
   - v3.3.7이 문제일 수 있음
   - v3.2.x 또는 v3.1.x 시도

3. **네트워크 문제 확인**
   - Cloud Run에서 외부 HTTP 요청 확인
   - 방화벽/네트워크 정책 점검

### 우선순위 2: 대안 검토
1. **Compute Engine 사용**
   - VM에서 직접 Nuclei 실행
   - 더 많은 제어 가능

2. **Cloud Functions로 분리**
   - 스캔 실행만 별도 서비스로

## API 엔드포인트

| Method | Endpoint | 설명 |
|--------|----------|------|
| POST | /api/scan | 스캔 시작 |
| GET | /api/scan/{scan_id} | 스캔 상태 조회 |
| POST | /api/analyze | AI 분석 요청 |
| GET | /api/badge/{scan_id} | 뱃지 이미지 |

## 테스트 사이트
- **testphp.vulnweb.com**: Acunetix 제공 취약점 테스트 사이트
- 기대 점수: ~86점 (로컬 테스트 기준)
- 현재 점수: 100점 (취약점 미탐지)

## 로그 확인 방법
```bash
# Cloud Run 로그 확인
gcloud run services logs read trust-api --region=asia-northeast3 --limit=100

# 특정 스캔 ID로 필터링
gcloud run services logs read trust-api --region=asia-northeast3 --limit=100 2>&1 | grep "SCAN_ID"
```

## 배포 방법
```bash
# 1. Docker 이미지 빌드
cd backend
gcloud builds submit --tag gcr.io/$(gcloud config get-value project)/trust-api:latest .

# 2. Cloud Run 배포
gcloud run deploy trust-api \
  --image gcr.io/$(gcloud config get-value project)/trust-api:latest \
  --region asia-northeast3 \
  --platform managed \
  --allow-unauthenticated \
  --memory 2Gi \
  --cpu 2 \
  --timeout 600 \
  --set-env-vars "환경변수들..."
```

---
작성일: 2026-01-29
작성자: Claude (이전 담당자)
