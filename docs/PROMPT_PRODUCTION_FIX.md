# 후임자 프롬프트 — Production Fix 실행

아래 프롬프트를 Claude Code에 그대로 붙여넣으면 됩니다.

---

## Phase 1 상태: ✅ 완료

Task 1~4는 이미 수정 완료 및 배포되었습니다. 건드리지 마세요.

---

## Phase 2 실행 프롬프트

```
docs/PRODUCTION_FIX_PLAN.md 파일을 읽고, Phase 2의 Task 5부터 Task 9까지 순서대로 실행해줘.
(Task 10은 보류, Task 11은 인프라라 건너뛰기.)

각 Task마다:
1. 현재 코드를 먼저 읽고 확인
2. 계획대로 수정
3. 빌드 확인 (프론트: `npx next build`, 백엔드: 문법 확인)
4. 수정 완료 후 다음 Task로 이동

실행 순서:
- Task 7 (Cookie Secure) → 가장 간단, 먼저
- Task 9 (Suspense fallback)
- Task 6 (Auth Redirect 검증)
- Task 5 (SSRF 검증 강화)
- Task 8 (Claude API 타임아웃)

모든 수정이 끝나면:
- 프론트 변경분(Task 5,6,7,9)은 하나의 커밋으로 커밋+푸쉬
- 백엔드 변경분(Task 8)은 별도 커밋으로 커밋+푸쉬
- 각 Task의 검증 방법도 알려줘

수정 시 주의사항:
- 기존 기능이 깨지지 않도록 최소한의 변경만
- 백엔드 수정 시 기존 import 패턴과 코드 스타일을 따라갈 것
- 불확실한 부분이 있으면 수정 전에 물어볼 것
```

---

## 상황별 추가 프롬프트

### Task 8 (Claude 타임아웃)만 별도 진행 시
```
docs/PRODUCTION_FIX_PLAN.md의 Task 8을 진행해줘.
backend/app/services/claude_analyzer.py에서 asyncio.to_thread 호출 2곳에
asyncio.wait_for(timeout=60) 래핑을 추가해줘.
에러 시 504 응답 + 로그 남기도록.
```

### Task 11 (Redis Rate Limiter) 진행 시
```
docs/PRODUCTION_FIX_PLAN.md의 Task 11을 진행하려고 해.
Option A (Redis) 방식으로 구현해줘.
Cloud Memorystore 설정은 내가 할테니, limiter.py 코드만 Redis 기반으로 변경해줘.
Redis URL은 환경변수 REDIS_URL로 받을 수 있게 해줘.
```

### Task 11 (단일 인스턴스) 진행 시
```
Cloud Run의 max-instances를 1로 설정하는 gcloud 명령어를 알려줘.
현재 서비스 이름은 trust-backend이고 리전은 asia-northeast3야.
```

### Task 10 (CSP) 조사 진행 시
```
Next.js 16에서 CSP의 script-src 'unsafe-inline'을 제거하고
nonce 기반 CSP로 전환하는 방법을 조사해줘.
현재 next.config.js의 CSP 설정을 읽고,
하이드레이션이 깨지지 않는 방법을 찾아줘.
```

### 전체 감사 결과 재확인 시
```
이전에 프로덕션 감사를 진행했었어. 결과는 아래와 같아:

완료된 항목:
- ✅ C-5: signOut 서버 무효화 (Task 1)
- ✅ C-6: AI analysis 백엔드 제한 (Task 2)
- ✅ H-2: Rate limiter v1 경로 매칭 (Task 3)
- ✅ H-9: GridScan dynamic import (Task 4)

남은 항목:
- H-6: SSRF 검증 강화 (Task 5)
- H-8: Auth redirect 미검증 (Task 6)
- H-4: Cookie Secure 플래그 (Task 7)
- M-1: Claude API 타임아웃 (Task 8)
- M-3: Suspense fallback (Task 9)
- M-4: CSP unsafe-inline (Task 10, 보류)
- H-1: Rate limiter 멀티 인스턴스 (Task 11, 장기)

docs/PRODUCTION_FIX_PLAN.md의 Phase 2가 완료된 상태에서,
추가로 수정해야 할 항목이 있는지 확인해줘.
```
