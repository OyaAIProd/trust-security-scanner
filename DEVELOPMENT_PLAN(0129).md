 Phase 1: 프로젝트 기반 구축 (1일차)           
                                               
 1.1 Frontend 설정 파일 생성                   
                                               
 파일 목록:                                    
 - /frontend/tsconfig.json                     
 - /frontend/next.config.js                    
 - /frontend/tailwind.config.ts                
 - /frontend/postcss.config.js                 
 - /.gitignore                                 
                                               
 1.2 Backend 프로젝트 구조 생성                
                                               
 backend/                                      
 ├── app/                                      
 │   ├── __init__.py                           
 │   ├── main.py                 # FastAPI     
 진입점                                        
 │   ├── config.py               # 환경변수    
 설정                                          
 │   ├── api/                                  
 │   │   ├── __init__.py                       
 │   │   └── routes/                           
 │   │       ├── __init__.py                   
 │   │       ├── scan.py         # POST        
 /api/scan, GET /api/scan/{id}                 
 │   │       └── analyze.py      # POST        
 /api/analyze                                  
 │   ├── services/                             
 │   │   ├── __init__.py                       
 │   │   ├── nuclei_scanner.py   # Nuclei 실행 
  서비스                                       
 │   │   ├── claude_analyzer.py  # Claude API  
 통합                                          
 │   │   └── supabase_client.py  # DB 연동     
 │   └── models/                               
 │       ├── __init__.py                       
 │       └── schemas.py          # Pydantic    
 스키마                                        
 ├── requirements.txt                          
 ├── Dockerfile                                
 └── .env.example                              
                                               
 1.3 Supabase 테이블 생성                      
                                               
 -- scans 테이블                               
 CREATE TABLE scans (                          
   id UUID PRIMARY KEY DEFAULT                 
 gen_random_uuid(),                            
   target_url TEXT NOT NULL,                   
   scan_mode TEXT DEFAULT 'quick',             
   status TEXT DEFAULT 'pending',              
   score INTEGER,                              
   grade TEXT,                                 
   summary JSONB,                              
   started_at TIMESTAMPTZ,                     
   completed_at TIMESTAMPTZ,                   
   created_at TIMESTAMPTZ DEFAULT NOW()        
 );                                            
                                               
 -- vulnerabilities 테이블                     
 CREATE TABLE vulnerabilities (                
   id UUID PRIMARY KEY DEFAULT                 
 gen_random_uuid(),                            
   scan_id UUID REFERENCES scans(id) ON DELETE 
  CASCADE,                                     
   template_id TEXT NOT NULL,                  
   name TEXT NOT NULL,                         
   severity TEXT NOT NULL,                     
   matched_at TEXT,                            
   extracted_results JSONB,                    
   category TEXT,                              
   description TEXT,                           
   before_code TEXT,                           
   after_code TEXT,                            
   ai_analyzed BOOLEAN DEFAULT FALSE,          
   created_at TIMESTAMPTZ DEFAULT NOW()        
 );                                            
                                               
 -- ai_cache 테이블                            
 CREATE TABLE ai_cache (                       
   template_id TEXT PRIMARY KEY,               
   cached_response JSONB NOT NULL,             
   usage_count INTEGER DEFAULT 1,              
   created_at TIMESTAMPTZ DEFAULT NOW(),       
   last_used_at TIMESTAMPTZ DEFAULT NOW()      
 );                                            
                                               
 -- trust_badges 테이블                        
 CREATE TABLE trust_badges (                   
   id UUID PRIMARY KEY DEFAULT                 
 gen_random_uuid(),                            
   scan_id UUID REFERENCES scans(id),          
   badge_url TEXT,                             
   embed_code TEXT,                            
   issued_at TIMESTAMPTZ DEFAULT NOW()         
 );                                            
                                               
 -- 인덱스                                     
 CREATE INDEX idx_scans_status ON              
 scans(status);                                
 CREATE INDEX idx_scans_created_at ON          
 scans(created_at DESC);                       
 CREATE INDEX idx_vulnerabilities_scan_id ON   
 vulnerabilities(scan_id);                     
                                               
 ---                                           
 Phase 2: Backend API 구현 (2일차)             
                                               
 2.1 API 엔드포인트 명세                       
                                               
 POST /api/scan                                
 // Request                                    
 {                                             
   "target_url": "https://example.com",        
   "scan_mode": "quick"  // "tech" | "quick" | 
  "full" | "critical"                          
 }                                             
                                               
 // Response                                   
 {                                             
   "scan_id": "uuid",                          
   "status": "processing",                     
   "target_url": "https://example.com",        
   "created_at": "2026-01-29T10:00:00Z"        
 }                                             
                                               
 GET /api/scan/{scan_id}                       
 // Response (processing)                      
 {                                             
   "scan_id": "uuid",                          
   "status": "processing",                     
   "progress": 45,                             
   "current_stage": "scanning"                 
 }                                             
                                               
 // Response (completed)                       
 {                                             
   "scan_id": "uuid",                          
   "status": "completed",                      
   "score": 72,                                
   "grade": "B",                               
   "summary": {                                
     "critical": 0,                            
     "high": 1,                                
     "medium": 3,                              
     "low": 5,                                 
     "info": 12                                
   },                                          
   "vulnerabilities": [                        
     {                                         
       "id": "uuid",                           
       "template_id": "exposed-panels",        
       "name": "Exposed Admin Panel",          
       "severity": "high",                     
       "matched_at":                           
 "https://example.com/admin",                  
       "ai_analyzed": false                    
     }                                         
   ]                                           
 }                                             
                                               
 POST /api/analyze                             
 // Request                                    
 {                                             
   "scan_id": "uuid",                          
   "vulnerability_ids": ["uuid1", "uuid2"]  // 
  선택, 비우면 전체 분석                       
 }                                             
                                               
 // Response                                   
 {                                             
   "analyzed_count": 2,                        
   "vulnerabilities": [                        
     {                                         
       "id": "uuid1",                          
       "description": "AI가 생성한 취약점      
 설명...",                                     
       "before_code": "// 취약한 코드",        
       "after_code": "// 수정된 코드",         
       "fix_steps": ["1단계", "2단계"],        
       "ai_analyzed": true                     
     }                                         
   ]                                           
 }                                             
                                               
 2.2 Nuclei 스캐너 서비스 (nuclei_scanner.py)  
                                               
 vibe_security_scanner_fixed.py 기반으로 async 
  서비스 구현:                                 
 - asyncio.subprocess로 비동기 실행            
 - JSONL 파싱 로직 재사용                      
 - 진행 상태 Supabase 업데이트                 
 - 타임아웃 처리 (기본 5분)                    
                                               
 2.3 보안 점수 계산 알고리즘                   
                                               
 def calculate_score(vulnerabilities: list) -> 
  tuple[int, str]:                             
     """                                       
     시작 점수: 100점                          
     차감:                                     
     - Critical: -25점 (최대 -50)              
     - High: -15점 (최대 -30)                  
     - Medium: -5점 (최대 -15)                 
     - Low: -2점 (최대 -6)                     
     - Info: -0점                              
                                               
     등급:                                     
     - A: 90-100                               
     - B+: 80-89                               
     - B: 70-79                                
     - B-: 60-69                               
     - C: 50-59                                
     - D: 40-49                                
     - F: 0-39                                 
     """                                       
                                               
 ---                                           
 Phase 3: Claude AI 통합 (3일차)               
                                               
 3.1 Claude 분석 서비스 (claude_analyzer.py)   
                                               
 시스템 프롬프트:                              
 당신은 보안 전문가입니다. Nuclei 스캔 결과를  
 분석하여:                                     
 1. 각 취약점의 심각도와 영향 범위를 초보자도  
 이해할 수 있게 설명                           
 2. 구체적인 수정 코드 제시 (Before/After)     
 3. 단계별 수정 가이드 제공                    
                                               
 반드시 아래 JSON 형식으로만 응답하세요:       
 {                                             
   "description": "취약점 설명 (2-3문장)",     
   "impact": "영향 범위",                      
   "category": "api_leak | exposure |          
 misconfig | cve | privacy_risk",              
   "before_code": "취약한 코드 예시",          
   "after_code": "수정된 코드",                
   "fix_steps": ["1단계", "2단계", "3단계"],   
   "fix_complexity": "simple | moderate |      
 complex",                                     
   "references": ["참고 링크"]                 
 }                                             
                                               
 3.2 캐싱 전략                                 
                                               
 - 캐시 키: template_id (동일 템플릿 = 동일    
 취약점 유형)                                  
 - TTL: 7일                                    
 - 캐시 히트 시 usage_count 증가, last_used_at 
  갱신                                         
                                               
 ---                                           
 Phase 4: Frontend 수정 (4일차)                
                                               
 4.1 새로운 타입 정의 (/frontend/lib/types.ts) 
                                               
 export type Severity = 'critical' | 'high' |  
 'medium' | 'low' | 'info';                    
                                               
 export interface NucleiVulnerability {        
   id: string;                                 
   template_id: string;                        
   name: string;                               
   severity: Severity;                         
   matched_at: string;                         
   extracted_results: string[];                
   category?: string;                          
   description?: string;                       
   before_code?: string;                       
   after_code?: string;                        
   fix_steps?: string[];                       
   ai_analyzed: boolean;                       
 }                                             
                                               
 export interface ScanResult {                 
   scan_id: string;                            
   status: 'pending' | 'processing' |          
 'completed' | 'failed';                       
   target_url: string;                         
   score?: number;                             
   grade?: string;                             
   progress?: number;                          
   summary?: {                                 
     critical: number;                         
     high: number;                             
     medium: number;                           
     low: number;                              
     info: number;                             
   };                                          
   vulnerabilities: NucleiVulnerability[];     
 }                                             
                                               
 4.2 컴포넌트 수정 사항                        
                                               
 page.tsx 수정:                                
 - scanId 상태 추가                            
 - scanResult 상태 추가                        
 - DashboardView에 scanResult 전달             
                                               
 ScanningView 수정:                            
 - Props에 scanId 추가                         
 - 하드코딩된 6초 → 실제 API 폴링 (2초 간격)   
 - 진행률을 API 응답 기반으로 표시             
                                               
 DashboardView 수정:                           
 - Props에 scanResult: ScanResult 추가         
 - Vulnerability 인터페이스를                  
 NucleiVulnerability로 교체                    
 - 심각도 색상 매핑 (5단계로 확장)             
 - 요약 카드를 동적 데이터로 변경              
 - "Get AI Insights" 버튼 추가 (ai_analyzed가  
 false인 항목용)                               
                                               
 4.3 API 클라이언트 (/frontend/lib/api.ts)     
                                               
 const API_URL =                               
 process.env.NEXT_PUBLIC_API_URL;              
                                               
 export async function startScan(targetUrl:    
 string, mode = 'quick') {                     
   const res = await                           
 fetch(`${API_URL}/api/scan`, {                
     method: 'POST',                           
     headers: { 'Content-Type':                
 'application/json' },                         
     body: JSON.stringify({ target_url:        
 targetUrl, scan_mode: mode })                 
   });                                         
   return res.json();                          
 }                                             
                                               
 export async function getScanStatus(scanId:   
 string) {                                     
   const res = await                           
 fetch(`${API_URL}/api/scan/${scanId}`);       
   return res.json();                          
 }                                             
                                               
 export async function                         
 analyzeVulnerabilities(scanId: string,        
 vulnIds?: string[]) {                         
   const res = await                           
 fetch(`${API_URL}/api/analyze`, {             
     method: 'POST',                           
     headers: { 'Content-Type':                
 'application/json' },                         
     body: JSON.stringify({ scan_id: scanId,   
 vulnerability_ids: vulnIds })                 
   });                                         
   return res.json();                          
 }                                             
                                               
 ---                                           
 Phase 5: 배포 (5일차)                         
                                               
 5.1 Backend 배포 (GCP Cloud Run)              
                                               
 Dockerfile:                                   
 FROM python:3.11-slim                         
                                               
 # Nuclei 설치                                 
 RUN apt-get update && apt-get install -y wget 
  unzip && \                                   
     wget https://github.com/projectdiscovery/ 
 nuclei/releases/download/v3.1.0/nuclei_3.1.0_ 
 linux_amd64.zip && \                          
     unzip nuclei_3.1.0_linux_amd64.zip && \   
     mv nuclei /usr/local/bin/ && \            
     rm nuclei_3.1.0_linux_amd64.zip && \      
     nuclei -update-templates                  
                                               
 WORKDIR /app                                  
 COPY requirements.txt .                       
 RUN pip install --no-cache-dir -r             
 requirements.txt                              
                                               
 COPY app/ ./app/                              
                                               
 ENV PORT=8080                                 
 EXPOSE 8080                                   
                                               
 CMD ["uvicorn", "app.main:app", "--host",     
 "0.0.0.0", "--port", "8080"]                  
                                               
 배포 명령어:                                  
 gcloud config set project                     
 gen-lang-client-0572075678                    
 cd backend                                    
 gcloud builds submit --tag                    
 gcr.io/gen-lang-client-0572075678/trust-api   
 gcloud run deploy trust-api \                 
   --image                                     
 gcr.io/gen-lang-client-0572075678/trust-api \ 
   --region asia-northeast3 \                  
   --platform managed \                        
   --allow-unauthenticated \                   
   --memory 2Gi \                              
   --cpu 2 \                                   
   --timeout 600                               
                                               
 5.2 Frontend 배포 (Vercel)                    
                                               
 cd frontend                                   
 vercel link                                   
 vercel env add NEXT_PUBLIC_API_URL production 
   # Cloud Run URL 입력                        
 vercel --prod                                 
                                               
 ---                                           
 수정 대상 파일 목록                           
                                               
 새로 생성                                     
 파일 경로: backend/app/main.py                
 용도: FastAPI 진입점                          
 ────────────────────────────────────────      
 파일 경로: backend/app/config.py              
 용도: 환경변수 설정                           
 ────────────────────────────────────────      
 파일 경로: backend/app/api/routes/scan.py     
 용도: 스캔 API                                
 ────────────────────────────────────────      
 파일 경로: backend/app/api/routes/analyze.py  
 용도: AI 분석 API                             
 ────────────────────────────────────────      
 파일 경로:                                    
 backend/app/services/nuclei_scanner.py        
 용도: Nuclei 실행                             
 ────────────────────────────────────────      
 파일 경로:                                    
 backend/app/services/claude_analyzer.py       
 용도: Claude 통합                             
 ────────────────────────────────────────      
 파일 경로:                                    
 backend/app/services/supabase_client.py       
 용도: DB 연동                                 
 ────────────────────────────────────────      
 파일 경로: backend/app/models/schemas.py      
 용도: Pydantic 모델                           
 ────────────────────────────────────────      
 파일 경로: backend/requirements.txt           
 용도: Python 의존성                           
 ────────────────────────────────────────      
 파일 경로: backend/Dockerfile                 
 용도: 컨테이너 설정                           
 ────────────────────────────────────────      
 파일 경로: frontend/lib/types.ts              
 용도: TypeScript 타입                         
 ────────────────────────────────────────      
 파일 경로: frontend/lib/api.ts                
 용도: API 클라이언트                          
 ────────────────────────────────────────      
 파일 경로: frontend/tsconfig.json             
 용도: TS 설정                                 
 ────────────────────────────────────────      
 파일 경로: frontend/next.config.js            
 용도: Next.js 설정                            
 기존 파일 수정                                
 파일 경로: proto/app/page.tsx                 
 수정 내용: scanId, scanResult 상태 추가       
 ────────────────────────────────────────      
 파일 경로:                                    
 proto/components/trust/scanning-view.tsx      
 수정 내용: API 폴링 구현                      
 ────────────────────────────────────────      
 파일 경로:                                    
 proto/components/trust/dashboard-view.tsx     
 수정 내용: Nuclei 출력 형식 대응              
 ---                                           
 검증 계획                                     
                                               
 단위 테스트                                   
                                               
 1. Nuclei 스캐너 서비스 - 테스트 URL 스캔     
 2. 점수 계산 알고리즘 - 다양한 취약점 조합    
 3. Claude 분석 서비스 - 캐시 히트/미스        
                                               
 통합 테스트                                   
                                               
 1. 전체 플로우: URL 입력 → 스캔 → 결과 표시 → 
  AI 분석                                      
 2. 테스트 대상: http://testphp.vulnweb.com    
 (알려진 취약 사이트)                          
                                               
 E2E 검증                                      
                                               
 1. 로컬 환경에서 전체 플로우 테스트           
 2. Cloud Run + Vercel 배포 후 실제 URL 스캔   
 테스트                                        
                                               
 ---                                           
 확정된 결정 사항                              
 ┌───────────┬──────────────┬────────────────┐ 
 │   항목    │     결정     │      근거      │ 
 ├───────────┼──────────────┼────────────────┤ 
 │ 스캔 진행 │ Polling (2초 │ Cloud Run      │ 
 │  표시     │  간격)       │ 호환성, 구현   │ 
 │           │              │ 단순성         │ 
 ├───────────┼──────────────┼────────────────┤ 
 │ Frontend  │ proto/ 폴더  │ 중복 방지,     │ 
 │ 구조      │ 직접 수정    │ 기존 디자인    │ 
 │           │              │ 유지           │ 
 ├───────────┼──────────────┼────────────────┤ 
 │ Trust     │ Shield.io    │ 익숙한 UX,     │ 
 │ Badge     │ 스타일       │ 빠른 구현      │ 
 ├───────────┼──────────────┼────────────────┤ 
 │           │ Quick 모드만 │ 단순한 UX,     │ 
 │ 스캔 모드 │  노출        │ 사용자 혼란    │ 
 │           │              │ 방지           │ 
 └───────────┴──────────────┴────────────────┘ 
 ---                                           
 구현 순서 체크리스트                          
                                               
 Phase 1: 프로젝트 기반 구축                   
                                               
 - Backend 프로젝트 구조 생성 (backend/)       
 - Proto 폴더에 누락된 설정 파일 추가          
 - Supabase 테이블 생성 (SQL 실행)             
 - .gitignore 생성                             
                                               
 Phase 2: Backend API 구현                     
                                               
 - FastAPI 앱 기본 구조 (main.py, config.py)   
 - Pydantic 스키마 정의 (schemas.py)           
 - Supabase 클라이언트 (supabase_client.py)    
 - Nuclei 스캐너 서비스 (nuclei_scanner.py)    
 - POST /api/scan 엔드포인트                   
 - GET /api/scan/{id} 엔드포인트               
 - 로컬 테스트                                 
                                               
 Phase 3: Claude AI 통합                       
                                               
 - Claude 분석 서비스 (claude_analyzer.py)     
 - AI 캐싱 로직 구현                           
 - POST /api/analyze 엔드포인트                
 - 로컬 테스트                                 
                                               
 Phase 4: Frontend 수정                        
                                               
 - TypeScript 타입 정의 (lib/types.ts)         
 - API 클라이언트 (lib/api.ts)                 
 - page.tsx 상태 관리 수정                     
 - scanning-view.tsx 폴링 구현                 
 - dashboard-view.tsx Nuclei 형식 대응         
 - 로컬 통합 테스트                            
                                               
 Phase 5: 배포                                 
                                               
 - Backend Dockerfile 작성                     
 - Cloud Run 배포                              
 - .env.local에 NEXT_PUBLIC_API_URL 추가       
 - Vercel 배포                                 
 - E2E 테스트   