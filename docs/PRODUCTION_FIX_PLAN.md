# Production Fix Plan — Trust Security Scanner

> 작성일: 2026-03-08
> 최종 업데이트: 2026-03-08
> 상태: Phase 1 완료, Phase 2 대기

---

## 개요

프로덕션 감사에서 발견된 보안/비용/성능 이슈를 우선순위 순으로 수정한다.
모든 수정은 기존 서비스 기능에 영향을 주지 않는 범위에서 진행한다.

- **Phase 1 (Task 1–4)**: ✅ 완료 — Critical/High 긴급 수정
- **Phase 2 (Task 5–10)**: 대기 — 잔여 High/Medium 수정
- **Phase 3 (Task 11)**: 장기 — 인프라 수정

---

# Phase 1 — ✅ 완료

> 아래 Task 1~4는 이미 수정 완료 및 배포됨. 참고용으로만 유지.

<details>
<summary>Task 1: signOut 서버 세션 무효화 (C-5) ✅</summary>

### 문제
`AuthButton.tsx`의 `handleSignOut`이 브라우저 쿠키만 삭제하고, 서버 세션을 무효화하지 않음.

### 수정 대상
- `components/trust/AuthButton.tsx` — `handleSignOut` 함수

### 수정 내용
```ts
const handleSignOut = async () => {
  const supabase = createClient();
  await supabase.auth.signOut();
  clearSupabaseCookies();
  window.location.href = "/";
};
```

### 검증 ✅
- 로그아웃 후 `sb-` 쿠키 없음 확인
- 로그아웃 후 `/history` 접근 시 비로그인 상태 확인
</details>

<details>
<summary>Task 2: AI Analysis 백엔드 무료 제한 (C-6) ✅</summary>

### 문제
Free 유저 AI 분석 제한이 프론트에서만 적용, 백엔드 직접 호출 시 무제한 사용 가능.

### 수정 대상
- `backend/app/api/routes/repo_scan.py` — 월별 AI 분석 횟수 제한 추가
- `backend/app/services/supabase_client.py` — `get_monthly_ai_analysis_count` 메서드 추가

### 검증 ✅
- Free 유저 AI 분석 정상 동작
- curl 직접 호출 시 월 제한 초과 429 응답
</details>

<details>
<summary>Task 3: Rate Limiter v1 경로 매칭 (H-2) ✅</summary>

### 문제
`/api/v1/scan`으로 요청하면 rate limit 우회 가능.

### 수정 대상
- `backend/app/limiter.py` — `_normalize_path` 추가, `repo-scan/{id}/analyze` rate limit 등록

### 검증 ✅
- `/api/v1/scan` 경로로 rate limit 정상 적용
</details>

<details>
<summary>Task 4: GridScan Dynamic Import (H-9) ✅</summary>

### 문제
`three` (~750KB) 정적 import로 초기 번들 크기 비대.

### 수정 대상
- `components/trust/landing-view.tsx` — `next/dynamic`으로 변경

### 검증 ✅
- GridScan 배경 정상 렌더
- `three` chunk가 별도 lazy load 확인
</details>

---

# Phase 2 — 대기 (승인 후 순차 진행)

## Task 5: SSRF 검증 강화 (H-6)

### 문제
`lib/validators.ts`의 URL 검증이 표준 IPv4만 차단.
아래 우회 방법으로 내부 네트워크 접근 가능:
- IPv6: `http://[::1]`, `http://[::ffff:127.0.0.1]`
- Decimal IP: `http://2130706433` (= 127.0.0.1)
- Octal IP: `http://0177.0.0.1` (= 127.0.0.1)
- `0.0.0.0` 외 zero 변형: `http://0x7f000001`

### 수정 대상
- `lib/validators.ts` — `validateUrl` 함수 (line 5-49)

### 현재 코드
```ts
// Block localhost
const lower = hostname.toLowerCase();
if (lower === "localhost" || lower === "0.0.0.0") {
  return { valid: false, error: "Internal addresses are not allowed" };
}

// Block internal/private IPs
const ipMatch = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
if (ipMatch) {
  const [, a, b] = ipMatch.map(Number);
  if (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  ) {
    return { valid: false, error: "Internal/private IP addresses are not allowed" };
  }
}
```

### 수정 코드
```ts
// Block localhost and loopback variants
const lower = hostname.toLowerCase();
if (
  lower === "localhost" ||
  lower === "0.0.0.0" ||
  lower.startsWith("[") ||           // IPv6 brackets: [::1], [::ffff:127.0.0.1]
  lower.includes(":")                // raw IPv6
) {
  return { valid: false, error: "Internal addresses are not allowed" };
}

// Block decimal IP (e.g., 2130706433 = 127.0.0.1)
if (/^\d+$/.test(hostname)) {
  return { valid: false, error: "Numeric IP addresses are not allowed" };
}

// Block octal/hex IP (e.g., 0177.0.0.1, 0x7f.0.0.1)
if (/^[0-9a-fA-Fx.]+$/.test(hostname) && /0[xX0-7]/.test(hostname)) {
  return { valid: false, error: "Encoded IP addresses are not allowed" };
}

// Block internal/private IPs (standard dotted decimal)
const ipMatch = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
if (ipMatch) {
  const [, a, b] = ipMatch.map(Number);
  if (
    a === 0 ||                                 // 0.*
    a === 127 ||                               // 127.*
    a === 10 ||                                // 10.*
    (a === 172 && b >= 16 && b <= 31) ||       // 172.16-31.*
    (a === 192 && b === 168) ||                // 192.168.*
    (a === 169 && b === 254)                   // 169.254.*
  ) {
    return { valid: false, error: "Internal/private IP addresses are not allowed" };
  }
}
```

### 영향도
- 일반 도메인/URL 사용에 영향 없음.
- 숫자만으로 된 호스트명, IPv6, 8진수/16진수 IP 입력만 차단됨.

### 검증
1. 정상 URL (`example.com`, `https://github.com`) → 통과 확인
2. `http://[::1]`, `http://2130706433`, `http://0177.0.0.1` → 차단 확인
3. `http://127.0.0.1`, `http://10.0.0.1` → 기존처럼 차단 확인

---

## Task 6: Auth Redirect 검증 (H-8)

### 문제
`app/auth/callback/route.ts`에서 `next` 쿼리 파라미터를 검증 없이 리다이렉트에 사용.
`?next=https://evil.com` 공격으로 OAuth 로그인 후 악의적 사이트로 이동 가능 (Open Redirect).

### 수정 대상
- `app/auth/callback/route.ts` — line 10, 17, 23

### 현재 코드
```ts
// line 10
let next = searchParams.get("next") ?? "/";

// line 16-18
const redirectCookie = cookieStore.get("auth_redirect");
if (redirectCookie?.value) {
  next = decodeURIComponent(redirectCookie.value);
}

// line 23
const response = NextResponse.redirect(`${origin}${next}`);
```

### 수정 코드
```ts
// line 10: 쿼리 파라미터에서 읽기
let next = searchParams.get("next") ?? "/";

// line 16-18: 쿠키에서 읽기
const redirectCookie = cookieStore.get("auth_redirect");
if (redirectCookie?.value) {
  next = decodeURIComponent(redirectCookie.value);
}

// ---- 추가: 경로 검증 ----
// 반드시 상대 경로(`/`로 시작)만 허용, 프로토콜/외부 도메인 차단
if (!next.startsWith("/") || next.startsWith("//")) {
  next = "/";
}

// line 23: 검증된 경로로 리다이렉트
const response = NextResponse.redirect(`${origin}${next}`);
```

### 영향도
- 정상 로그인 플로우 영향 없음. 기존에 저장되는 `auth_redirect` 값은 항상 `/` 시작 상대경로.
- `?next=https://evil.com` 같은 외부 리다이렉트만 차단.

### 검증
1. GitHub 로그인 → `/history`에서 로그인 시 `/history`로 돌아오는지 확인
2. `/auth/callback?code=xxx&next=https://evil.com` → `/`로 리다이렉트 확인
3. `/auth/callback?code=xxx&next=//evil.com` → `/`로 리다이렉트 확인

---

## Task 7: Auth Cookie Secure 플래그 (H-4)

### 문제
`auth_redirect` 쿠키에 `Secure` 플래그가 없어, HTTP 연결에서 쿠키가 평문 노출될 수 있음.
프로덕션은 HTTPS지만 방어적으로 설정해야 함.

### 수정 대상
- `components/trust/AuthButton.tsx` — line 98
- `components/trust/client-app.tsx` — line 73

### 현재 코드 (두 파일 동일 패턴)
```ts
document.cookie = `auth_redirect=${encodeURIComponent(currentPath)}; path=/; max-age=600; SameSite=Lax`;
```

### 수정 코드
```ts
document.cookie = `auth_redirect=${encodeURIComponent(currentPath)}; path=/; max-age=600; SameSite=Lax; Secure`;
```

### 영향도
- 프로덕션(HTTPS) 환경에서 동작 동일.
- `localhost` 개발 시 `http://`에서 쿠키가 안 보일 수 있으나, `localhost`는 Secure 쿠키 예외 처리됨.

### 검증
1. GitHub 로그인 → 로그인 후 원래 페이지로 정상 리다이렉트 확인
2. DevTools > Application > Cookies에서 `auth_redirect` 쿠키에 `Secure` 체크 확인

---

## Task 8: Claude API 타임아웃 (M-1)

### 문제
`claude_analyzer.py`에서 `asyncio.to_thread`로 Claude API를 호출하지만 타임아웃이 없음.
Claude API가 무응답이면 해당 요청이 영구 대기 → Cloud Run 인스턴스 리소스 점유.

### 수정 대상
- `backend/app/services/claude_analyzer.py` — line 119, 609

### 현재 코드 (두 곳 동일 패턴)
```python
# line 119
message = await asyncio.to_thread(
    lambda: self.client.messages.create(
        model=self.model,
        max_tokens=1500,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_prompt}]
    )
)

# line 609
message = await asyncio.to_thread(
    lambda: self.client.messages.create(
        model=self.model,
        max_tokens=2000,
        temperature=0,
        system=REPO_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_prompt}],
    )
)
```

### 수정 코드
```python
CLAUDE_API_TIMEOUT = 60  # 60초 타임아웃

# line 119 수정
try:
    message = await asyncio.wait_for(
        asyncio.to_thread(
            lambda: self.client.messages.create(
                model=self.model,
                max_tokens=1500,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user_prompt}]
            )
        ),
        timeout=CLAUDE_API_TIMEOUT,
    )
except asyncio.TimeoutError:
    logger.error("claude_api_timeout", timeout=CLAUDE_API_TIMEOUT)
    raise HTTPException(status_code=504, detail="AI analysis timed out. Please try again.")

# line 609도 동일하게 wrap
```

### 영향도
- 정상 응답(보통 5~15초)에는 영향 없음.
- 60초 초과 시 504 에러 반환 → 프론트에서 "다시 시도" 안내 가능.

### 검증
1. AI 분석 정상 실행 확인 (기존과 동일 동작)
2. 로그에서 타임아웃 에러 미발생 확인
3. (선택) Claude API를 임시로 잘못된 모델로 변경 → 타임아웃 동작 확인

---

## Task 9: Suspense Fallback 추가 (M-3)

### 문제
`app/report/[scanId]/page.tsx`에서 `<Suspense>` 사용 시 `fallback` prop이 없음.
React 규칙상 `fallback` 필수. 로딩 중 사용자에게 빈 화면이 보임.

### 수정 대상
- `app/report/[scanId]/page.tsx` — line 57

### 현재 코드
```tsx
<Suspense>
  <ReportClient scanId={scanId} />
</Suspense>
```

### 수정 코드
```tsx
<Suspense fallback={
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400" />
  </div>
}>
  <ReportClient scanId={scanId} />
</Suspense>
```

### 영향도
- 로딩 중 스피너 표시. 기존 기능에 영향 없음.

### 검증
1. `/report/{scanId}` 접속 시 스피너가 잠시 보이고 정상 로드 확인
2. 느린 네트워크(DevTools > Network > Slow 3G) 시뮬레이션으로 스피너 노출 확인

---

## Task 10: CSP unsafe-inline 개선 (M-4) — 보류

### 문제
`next.config.js`의 CSP에 `script-src 'self' 'unsafe-inline'`이 포함되어 XSS 방어 효과 감소.

### 수정 대상
- `next.config.js` — line 46

### 현재 코드
```js
"script-src 'self' 'unsafe-inline'",
```

### 상태: ⚠️ 보류

**이유**: Next.js가 내부적으로 inline script를 사용하여, `unsafe-inline`을 제거하면 하이드레이션이 깨질 수 있음.
정확한 해결을 위해서는:
1. `next.config.js`에서 `nonce` 기반 CSP 설정
2. 또는 Next.js의 실험적 CSP 지원(`experimental.serverActions.bodySizeLimit` 등) 활용

현재 프레임워크 수준의 변경이 필요하므로 Phase 2에서 보류.
`style-src 'unsafe-inline'`은 Tailwind CSS가 inline style을 사용하므로 당분간 유지 필요.

### 검증 (수정 시)
1. 모든 페이지에서 CSP 에러 없이 정상 동작 확인
2. Chrome DevTools > Console에서 CSP 위반 로그 없음 확인

---

# Phase 3 — 장기

## Task 11: Rate Limiter 멀티 인스턴스 대응 (H-1)

### 문제
현재 in-memory rate limiter는 Cloud Run 인스턴스별로 독립 동작.
인스턴스가 N개면 실질 제한이 N배로 완화됨.

### 수정 방향 (2가지 옵션)

#### Option A: Redis 기반 분산 Rate Limiter
- Cloud Memorystore (Redis) 인스턴스 추가
- `limiter.py`를 Redis 기반으로 교체
- 장점: 정확한 제한 / 단점: 인프라 비용 + 설정 복잡도

#### Option B: Cloud Run 인스턴스 수 제한 (간단)
- Cloud Run `--max-instances=1` 설정으로 단일 인스턴스 강제
- 장점: 코드 변경 없음 / 단점: 동시 처리 성능 제한

### 추천
현재 트래픽 규모에서는 **Option B**가 현실적. 트래픽이 늘면 Option A로 전환.

### 영향도
- Option B: 동시 요청 처리량이 제한될 수 있으나, 현재 트래픽에서는 문제 없음.

---

# 실행 순서 (Phase 2)

```
Task 7  (Cookie Secure)   → 프론트 2파일, 한 줄씩, 2분
Task 9  (Suspense)        → 프론트 1파일, 5분
Task 6  (Auth Redirect)   → 프론트 1파일, 5분
Task 5  (SSRF 검증)       → 프론트 1파일, 10분
Task 8  (Claude 타임아웃)  → 백엔드 1파일, 15분
Task 10 (CSP)             → 보류
Task 11 (멀티 인스턴스)    → 인프라, 별도 판단
```

- Task 5,6,7,9는 프론트만 수정 → 커밋 후 Vercel 자동 배포
- Task 8은 백엔드 수정 → Cloud Run 재배포 필요
- Task 10은 Next.js 프레임워크 수준 조사 필요 → 보류
- Task 11은 트래픽 상황 보고 판단
