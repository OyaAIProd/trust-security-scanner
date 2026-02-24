# Trust Security Scanner — GTM (Go-To-Market) 전략 보고서

> **작성일**: 2026-02-18
> **버전**: v1.0
> **현재 제품 상태**: MVP 완성 (P0~P2 고도화 완료), 수익화 미구현
> **목표**: 6개월 내 MRR $3,000 달성 (Pro 구독자 250명)

---

## 목차

1. [시장 분석](#1-시장-분석)
2. [제품 포지셔닝](#2-제품-포지셔닝)
3. [고객 페르소나](#3-고객-페르소나)
4. [가격 전략 요약](#4-가격-전략-요약)
5. [GTM 실행 전략](#5-gtm-실행-전략)
6. [유통 채널 전략](#6-유통-채널-전략)
7. [구현 로드맵 (상세)](#7-구현-로드맵-상세)
8. [성공 지표 & KPI](#8-성공-지표--kpi)
9. [리스크 분석](#9-리스크-분석)
10. [예산 계획](#10-예산-계획)

---

## 1. 시장 분석

### 1.1 TAM / SAM / SOM

```
TAM (전체 시장)
웹 애플리케이션 보안 시장 전체
  2025년: $7.3B → 2030년: $18.2B (CAGR 20%)
  출처: MarketsandMarkets, 2024

SAM (유효 시장)
중소 개발팀 / 인디 개발자 대상 셀프서비스 보안 스캐너
  추정 규모: ~$800M (TAM의 약 11%)
  근거: GitHub 개인 계정 1억명 중 독립 개발자 추정 20% = 2천만명
        이 중 보안 인식 있는 개발자 5% = 100만명
        연 $100 지불 의향 기준 = $100M (보수적 추정)

SOM (실제 획득 가능 시장, 12개월)
  목표: Pro 구독자 250명 × $12/월 × 12개월 = $36,000 ARR
  이는 SAM의 0.004% — 매우 현실적인 목표
```

### 1.2 경쟁 환경

| 경쟁사 | 포지션 | 가격 | Trust 대비 차이 |
|--------|--------|------|----------------|
| **Detectify** | 기업 웹 보안 | $89/월~ | 10x 비쌈, 기업용 UI, 인디 개발자 UX 나쁨 |
| **Intruder** | SMB 취약점 스캐너 | $113/월~ | 9x 비쌈, 복잡한 설정, AI 분석 없음 |
| **Snyk** | 코드/의존성 보안 | Free + $25/user | 코드 중심, 웹 스캐닝 없음 |
| **Burp Suite** | 전문가 침투테스트 | $449/년 | 전문가 도구, 인디 개발자에게 진입장벽 높음 |
| **OWASP ZAP** | 오픈소스 스캐너 | Free | UI/UX 열악, AI 분석 없음, 설치형 |
| **GitHub Advanced Security** | 코드 보안 | $49/user/월 | GitHub 종속, 웹 취약점 스캔 없음 |

### 1.3 Trust의 핵심 차별점

```
경쟁사가 못 하는 것:
1. URL 입력만으로 즉시 웹 취약점 스캔 (설치 불필요)
2. AI가 한국어/영어로 취약점 설명 + 수정 코드 제공
3. GitHub 레포 + 웹 URL 통합 스캔 (시크릿, SAST, 웹 취약점 한 번에)
4. 인디 개발자 가격대 ($12/월)
5. 30초 내 결과 — 데모하기 좋은 속도
```

### 1.4 시장 트렌드

- **"Shift Left" 보안**: 개발 초기에 보안 검사 → 개발자 도구로서의 보안 수요 증가
- **AI 보안 도구 붐**: GitHub Copilot이 코드 생성을 대중화한 것처럼, AI 보안 분석 대중화 시작
- **바이브코딩 리스크**: AI로 빠르게 코드 짜는 인디 개발자 증가 → 보안 검증 수요 동반 증가
- **개인정보/GDPR 강화**: 소규모 사이트도 규정 준수 압박 증가

---

## 2. 제품 포지셔닝

### 2.1 포지셔닝 선언문

```
[인디 개발자와 소규모 팀]을 위한
[AI 기반 웹 보안 스캐너]로서,
[기존 기업용 보안 도구들]과 달리
[30초 내 AI 분석 + 수정 코드 제공]을 제공한다.
```

### 2.2 메시지 계층

**핵심 메시지 (Headline):**
> "Your AI security co-pilot for indie projects. Scan in 30 seconds, fix with AI."

**서브 메시지:**
> "Enterprise-grade vulnerability scanning at indie developer prices. No setup, no agent, no complexity."

**소셜 증명 앵커:**
> "Used by 1,000+ developers to find and fix security vulnerabilities before they go viral."

### 2.3 포지셔닝 맵

```
                    HIGH PRICE
                        │
            Detectify   │   Qualys
            Intruder    │   Wiz
                        │
COMPLEX ────────────────┼──────────────── SIMPLE
(기업용)                │               (개발자용)
                        │
              Burp Suite │  ★ TRUST
                OWASP ZAP│  Snyk (Free)
                        │
                    LOW PRICE
```

Trust는 "Simple + Low Price" 사분면에서 유일하게 AI 분석을 제공하는 포지션.

---

## 3. 고객 페르소나

### Persona A — "바이브 코더" (주력 타겟, 60%)

```
이름: Alex Chen
나이: 24세
직업: 인디 해커 / 사이드 프로젝트 개발자
지역: 미국, 한국, 동남아 (영어 커뮤니티)

행동 패턴:
- Hacker News, Product Hunt 매일 확인
- GitHub 스타 5,000+ 프로젝트 다수 보유
- AI 도구(Cursor, Copilot)로 빠르게 빌드
- 보안은 "나중에 생각" 습관

Pain Points:
- 내 사이트가 안전한지 모름
- 보안 도구는 복잡하고 비쌈
- 기술적 설명은 이해하지만 "어떻게 고치나"가 막힘

Trust 사용 트리거:
- 커뮤니티에서 보안 사고 뉴스 봄
- 다른 개발자가 Trust 배지 달린 README 봄
- Product Hunt에서 Trust 발견

기꺼이 지불할 금액: $10-15/월
```

### Persona B — "성장하는 스타트업 CTO" (전환율 타겟, 25%)

```
이름: Sarah Kim
나이: 31세
직업: 초기 스타트업 CTO (팀 5-10명)
지역: 미국, 유럽

행동 패턴:
- 팀 보안 의식 제고 필요성 인식
- 컴플라이언스 요건 (GDPR, SOC2) 준비 시작
- 비용 효율 중시, SaaS 스택 관리

Pain Points:
- 기업용 도구는 너무 비쌈
- 보안 전담 인력 없음
- 정기적 보안 점검 체계 필요

Trust 사용 트리거:
- 팀 레포 + 프로덕션 URL 한번에 스캔 가능
- 예약 스캔으로 주간 자동 보안 리포트
- $12/월로 팀 전체 커버 가능

기꺼이 지불할 금액: $20-50/월 (팀 단위)
→ Trust의 현재 단일 계정 $12 → 팀 플랜 도입 시 전환 타겟
```

### Persona C — "보안 의식 있는 프리랜서" (롱테일, 15%)

```
이름: Marco Santos
나이: 28세
직업: 풀스택 프리랜서 개발자
지역: 브라질, 인도, 동유럽

행동 패턴:
- 클라이언트 프로젝트 납품 전 보안 검사 니즈
- 포트폴리오에 "보안 검증" 항목 추가 원함
- Trust 배지를 클라이언트에게 제공

Pain Points:
- 클라이언트가 "보안 검사 했나요?" 요청
- 전문 보안 감사는 비용 수천 달러
- 간단한 체크리스트 필요

Trust 사용 트리거:
- 클라이언트 납품 전 스캔
- 배지 발급으로 신뢰성 증명

기꺼이 지불할 금액: $8-12/월
```

---

## 4. 가격 전략 요약

> 상세 내용은 `PRICING_POLICY.md` 참조.

| | Free | Pro |
|--|------|-----|
| 정상가 | $0 | $12/월 ($99/년) |
| 오픈 이벤트 | — | **$9.9/월** (첫 결제, 선착순 100명) |
| 핵심 차별 기능 | 취약점 목록 + 점수 | AI 분석 + 예약 스캔 + 내보내기 |

**무료 체험**: 첫 번째 URL 스캔에 한해 AI 분석 포함 전체 Pro 경험 제공 (카드 불필요)

---

## 5. GTM 실행 전략

### 5.1 론칭 페이즈 (Phase 0 → Launch)

**목표**: 첫 100명 Pro 전환

```
타임라인: 결제 시스템 구축 완료 후 D-Day (Product Hunt 론칭)

D-7 ~ D-1: 워밍업
  - Hacker News "Show HN" 드래프트 준비
  - Product Hunt 제품 페이지 준비 (스크린샷, 데모 영상 60초)
  - 핵심 유저 5-10명 베타 테스터로 사전 온보딩 → 리뷰/추천 확보
  - X(Twitter), LinkedIn 티저 포스팅

D-Day: Product Hunt 론칭
  - 오전 12:01 AM PST 등록 (PH 알고리즘 최대 노출 시간)
  - 본인 네트워크에 업보트 요청
  - Comment에 기술적 깊이 있는 창업자 답변 (신뢰도)
  - $9.9 오픈 이벤트 "PH 론칭 기념" 코드로 연결

D+1 ~ D+7: 모멘텀 유지
  - Hacker News "Show HN: I built an AI security scanner..."
  - Reddit: r/webdev, r/netsec, r/SideProject, r/startups
  - Dev.to / Hashnode 기술 블로그 (Trust 개발기)
  - Twitter/X 스레드: "내 사이트 스캔해봤더니..."
```

### 5.2 성장 페이즈 (Phase 1: Month 1-3)

**목표**: MRR $500 달성 (Pro 42명)

```
콘텐츠 마케팅 (가장 중요):
  - "Top 10 security mistakes indie devs make" 블로그 → SEO
  - "How I found XSS in my own app using Trust" 케이스 스터디
  - 주요 취약점 설명 시리즈 (XSS, SSRF, SQLi 각각 포스팅)
  - YouTube: 실제 스캔 데모 영상 (2-3분)

배지 바이럴 (핵심 그로스 루프):
  - Trust 배지를 README에 다는 개발자 → 다른 개발자가 클릭
  - 배지 클릭 → 랜딩 페이지 → 즉시 스캔 → 전환
  - 배지 클릭 트래킹으로 가장 효과적인 레포 파악

커뮤니티 빌딩:
  - Discord 서버 오픈 (보안 질문 답변, 피드백 수집)
  - GitHub Discussions 활성화
  - Indie Hackers 제품 페이지 등록 + 정기 업데이트
```

### 5.3 확장 페이즈 (Phase 2: Month 4-6)

**목표**: MRR $3,000 달성 (Pro 250명)

```
파트너십:
  - Vercel / Netlify 파트너 앱 등록 (개발자 배포 플로우에 노출)
  - GitHub Marketplace 등록 (GitHub Action으로 CI/CD 통합)
  - Indie Hackers 스폰서십 ($500-1000/월, ROI 측정 후 판단)

콘텐츠 SEO 성숙:
  - "free security scanner" 키워드 타겟 블로그 포스트
  - 경쟁사 비교 페이지 ("Trust vs Detectify", "Trust vs Intruder")
  - 취약점 교육 허브 페이지 (Trust를 SEO 허브로 포지셔닝)

팀 플랜 도입:
  - Persona B (CTO) 니즈 충족
  - $39/월 3 seats, $12/추가 seat
  - 기존 Pro 유저 업셀 캠페인
```

---

## 6. 유통 채널 전략

### 6.1 채널별 우선순위 및 전략

| 채널 | 우선순위 | 예상 CAC | 전환 경로 |
|------|---------|---------|----------|
| **Trust 배지 (바이럴)** | ★★★★★ | ~$0 | 배지 클릭 → 스캔 → 전환 |
| **Product Hunt** | ★★★★★ | ~$0 | 론칭 → 무료 스캔 → 전환 |
| **Hacker News** | ★★★★☆ | ~$0 | Show HN → 기술 커뮤니티 → 전환 |
| **SEO/블로그** | ★★★★☆ | ~$0 (시간 비용) | 검색 → 랜딩 → 스캔 → 전환 |
| **Reddit** | ★★★☆☆ | ~$0 | 게시물 → 랜딩 → 스캔 → 전환 |
| **Twitter/X** | ★★★☆☆ | ~$0 | 스레드 → 팔로우 → 스캔 → 전환 |
| **GitHub Action** | ★★★☆☆ | ~$0 | Action 사용 → Pro 기능 필요 → 전환 |
| **유료 광고** | ★☆☆☆☆ | 높음 | 초기에는 비추. MRR $2,000 이후 검토 |

### 6.2 핵심 그로스 루프: 배지 바이럴

```
개발자 A가 Trust로 스캔
    → 대시보드에서 "Trust 배지 발급"
    → README.md에 배지 삽입
    → GitHub에서 다른 개발자 B가 배지 클릭
    → Trust 랜딩 페이지 도달
    → "내 사이트도 스캔해보고 싶다"
    → 무료 스캔 → AI 분석 체험 → Pro 전환
    → 개발자 B도 배지 발급 → 루프 반복
```

배지 클릭률이 전체 수익화의 핵심 지표. 배지 디자인 A/B 테스트 필수.

### 6.3 GitHub Action 통합 (월 1-2 이후)

```yaml
# .github/workflows/security-scan.yml
- name: Trust Security Scan
  uses: trust-security/scan-action@v1
  with:
    url: ${{ vars.PRODUCTION_URL }}
    api-key: ${{ secrets.TRUST_API_KEY }}
```

- PR마다 자동 스캔 + GitHub Check 결과 표시
- Free: 기본 스캔 결과만
- Pro: AI 분석 결과 + PR 코멘트 자동 작성
- 이 기능이 B2B(팀) 전환의 핵심 트리거

---

## 7. 구현 로드맵 (상세)

### 전제 조건
- 현재 상태: MVP 완성 (스캔, AI 분석, 배지, 예약 스캔 전부 동작)
- 기술 스택: Next.js 16 (Vercel) + FastAPI (Cloud Run) + Supabase
- CI/CD: GitHub Actions 자동 배포 구성 완료

---

### Phase 1: Auth + Identity (Week 1-2)
**목표: 사용자 신원 확보 — 결제의 전제조건**

#### Week 1: Supabase Auth 설정 + 백엔드 연동

**1-1. Supabase 콘솔 설정 (30분)**
```
1. Supabase Dashboard → Authentication → Providers
2. GitHub OAuth 활성화
3. GitHub Developer Settings → OAuth App 생성
   - Homepage URL: https://trust-security.vercel.app
   - Callback URL: https://{supabase-project}.supabase.co/auth/v1/callback
4. Client ID / Secret → Supabase에 입력
```

**1-2. Supabase DB 마이그레이션**
```sql
-- public.users 테이블 (Supabase Auth의 auth.users와 연결)
CREATE TABLE public.users (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT,
  github_username TEXT,
  github_avatar_url TEXT,
  plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  first_scan_used BOOLEAN DEFAULT FALSE,  -- "첫 스캔 Full Pro" 사용 여부
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS 정책
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own data" ON public.users
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own data" ON public.users
  FOR UPDATE USING (auth.uid() = id);

-- auth.users 생성 시 자동으로 public.users 생성하는 트리거
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, github_username, github_avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'user_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- scans 테이블에 user_id 추가 (기존 데이터 유지 — nullable)
ALTER TABLE public.scans ADD COLUMN user_id UUID REFERENCES public.users(id);
ALTER TABLE public.repo_scans ADD COLUMN user_id UUID REFERENCES public.users(id);

-- subscriptions 테이블
CREATE TABLE public.subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  status TEXT CHECK (status IN ('active', 'canceled', 'past_due', 'trialing', 'incomplete')),
  plan TEXT CHECK (plan IN ('pro_monthly', 'pro_yearly')),
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own subscription" ON public.subscriptions
  FOR SELECT USING (auth.uid() = user_id);
```

**1-3. 백엔드: Supabase JWT 검증 미들웨어**
```python
# backend/app/api/auth.py (신규)
from fastapi import Depends, HTTPException, Request
from app.config import get_settings

async def get_current_user(request: Request) -> dict | None:
    """
    Authorization: Bearer {supabase_access_token} 헤더에서 사용자 정보 추출.
    토큰 없으면 None 반환 (선택적 인증 지원 — 비회원도 스캔 가능).
    """
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None

    token = auth_header.split(" ")[1]
    settings = get_settings()

    # Supabase JWT 검증 (supabase-py 클라이언트 활용)
    try:
        supabase = get_supabase_service()
        user = await asyncio.to_thread(
            lambda: supabase.client.auth.get_user(token)
        )
        return user.user if user else None
    except Exception:
        return None

async def require_auth(user=Depends(get_current_user)) -> dict:
    """인증 필수 엔드포인트용 의존성"""
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user
```

**1-4. 스캔 엔드포인트에 user_id 연결**
```python
# backend/app/api/routes/scan.py 수정
@router.post("/scan")
async def start_scan(
    scan_req: ScanRequest,
    request: Request,
    current_user=Depends(get_current_user),  # 선택적 인증
):
    user_id = current_user.id if current_user else None
    # create_scan() 호출 시 user_id 전달
    scan = await supabase.create_scan(ScanCreate(...), user_id=user_id)
```

#### Week 2: 프론트엔드 Auth UI

**2-1. Supabase JS 클라이언트 설정**
```typescript
// lib/supabase.ts (신규)
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

**2-2. AuthButton 컴포넌트**
```typescript
// components/trust/AuthButton.tsx (신규)
"use client";
// - 비로그인: "GitHub으로 로그인" 버튼
// - 로그인: 아바타 + "Pro" 뱃지 (구독 중인 경우)
// - 로그인 시 오른쪽 상단 고정 위치
// - 클릭 시 드롭다운: 프로필, 구독 관리, 로그아웃
```

**2-3. Vercel 환경변수 추가**
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

---

### Phase 2: Stripe 결제 연동 (Week 3-4)
**목표: 실제 돈을 받는 파이프 구축**

#### Week 3: Stripe 설정 + 백엔드 결제 엔드포인트

**3-1. Stripe 계정 설정**
```
1. stripe.com 가입 → 비즈니스 정보 입력
2. Products 생성:
   - "Trust Pro Monthly": $12/월 recurring
   - "Trust Pro Yearly": $99/년 recurring
   - 오픈 이벤트 Coupon: LAUNCH2026, percent_off=17.5%, once, max_redemptions=100
3. Customer Portal 활성화 (Stripe Dashboard → Settings → Customer Portal)
   - 취소 허용, 플랜 변경 허용
   - 브랜딩: Trust 로고 + 다크 테마
4. Webhook 엔드포인트 등록: https://trust-backend-xxx.run.app/api/webhooks/stripe
   - 이벤트: checkout.session.completed, customer.subscription.updated,
             customer.subscription.deleted, invoice.payment_failed
```

**3-2. 백엔드 Stripe 엔드포인트**
```python
# backend/app/api/routes/billing.py (신규)
import stripe
from fastapi import APIRouter, Depends, Request, HTTPException
from app.api.auth import require_auth
from app.config import get_settings

router = APIRouter()

@router.post("/billing/create-checkout")
async def create_checkout_session(
    plan: str,  # "monthly" | "yearly"
    current_user=Depends(require_auth),
):
    """
    Stripe Checkout 세션 생성.
    오픈 이벤트 기간: LAUNCH2026 쿠폰 자동 적용.
    """
    settings = get_settings()
    stripe.api_key = settings.stripe_secret_key

    price_id = (
        settings.stripe_price_monthly if plan == "monthly"
        else settings.stripe_price_yearly
    )

    # Stripe Customer 조회 또는 생성
    supabase = get_supabase_service()
    subscription = await supabase.get_subscription_by_user(current_user.id)

    if subscription and subscription.get("stripe_customer_id"):
        customer_id = subscription["stripe_customer_id"]
    else:
        customer = await asyncio.to_thread(
            lambda: stripe.Customer.create(
                email=current_user.email,
                metadata={"user_id": str(current_user.id)}
            )
        )
        customer_id = customer.id

    # 오픈 이벤트 쿠폰 적용 여부 확인
    coupon_valid = await check_launch_coupon_valid()
    discounts = [{"coupon": "LAUNCH2026"}] if coupon_valid and plan == "monthly" else []

    session = await asyncio.to_thread(
        lambda: stripe.checkout.Session.create(
            customer=customer_id,
            payment_method_types=["card"],
            line_items=[{"price": price_id, "quantity": 1}],
            mode="subscription",
            discounts=discounts,
            success_url=f"https://trust-security.vercel.app/?checkout=success",
            cancel_url=f"https://trust-security.vercel.app/?checkout=canceled",
            metadata={"user_id": str(current_user.id)},
        )
    )

    return {"checkout_url": session.url}


@router.post("/billing/customer-portal")
async def create_customer_portal(current_user=Depends(require_auth)):
    """Stripe Customer Portal 세션 생성 (구독 관리 페이지)"""
    # 구독 정보에서 stripe_customer_id 조회 후 포털 URL 반환
    ...


@router.post("/api/webhooks/stripe")
async def stripe_webhook(request: Request):
    """
    Stripe webhook 처리.
    - checkout.session.completed: subscriptions 테이블 생성/업데이트, users.plan = 'pro'
    - customer.subscription.updated: 상태 동기화
    - customer.subscription.deleted: users.plan = 'free'
    - invoice.payment_failed: 알림 이메일 발송
    """
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature")
    settings = get_settings()

    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, settings.stripe_webhook_secret
        )
    except stripe.error.SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Invalid signature")

    if event["type"] == "checkout.session.completed":
        session = event["data"]["object"]
        user_id = session["metadata"]["user_id"]
        await handle_checkout_completed(user_id, session)

    elif event["type"] == "customer.subscription.deleted":
        subscription = event["data"]["object"]
        await handle_subscription_canceled(subscription)

    # ... 추가 이벤트 처리

    return {"status": "ok"}
```

**3-3. Config 업데이트**
```python
# backend/app/config.py 추가
stripe_secret_key: str = ""
stripe_webhook_secret: str = ""
stripe_price_monthly: str = ""   # price_xxx
stripe_price_yearly: str = ""    # price_xxx
```

**3-4. deploy-backend.yml 업데이트**
```yaml
--set-env-vars "STRIPE_SECRET_KEY=${{ secrets.STRIPE_SECRET_KEY }}" \
--set-env-vars "STRIPE_WEBHOOK_SECRET=${{ secrets.STRIPE_WEBHOOK_SECRET }}" \
--set-env-vars "STRIPE_PRICE_MONTHLY=${{ secrets.STRIPE_PRICE_MONTHLY }}" \
--set-env-vars "STRIPE_PRICE_YEARLY=${{ secrets.STRIPE_PRICE_YEARLY }}"
```

#### Week 4: 프론트엔드 결제 플로우

**4-1. 업그레이드 모달 컴포넌트**
```typescript
// components/trust/UpgradeModal.tsx (신규)
"use client";
// - trigger: 잠긴 기능 클릭 시 표시
// - 프리징 UI: Free vs Pro 비교 카드
// - 가격: ~~$12/월~~ → $9.9/월 (오픈 이벤트)
// - "Pro 시작하기" 버튼 → /api/billing/create-checkout → Stripe Checkout 리다이렉트
// - "연간으로 31% 절약" 탭 전환 옵션
```

**4-2. 구독 상태 Context**
```typescript
// lib/subscription.ts (신규)
// useSubscription() 훅: 현재 사용자의 plan 상태 반환
// - supabase.auth.getUser() + public.users 조회
// - 'free' | 'pro' | null(비로그인)
```

**4-3. 결제 완료 후 처리**
```typescript
// app/page.tsx 또는 client-app.tsx
// ?checkout=success 파라미터 감지 → "Pro 업그레이드 완료!" 토스트 표시
// ?checkout=canceled → 조용히 무시
```

---

### Phase 3: Freemium 게이트 구현 (Week 5-6)
**목표: 무료 → 유료 전환 트리거 UI**

#### Week 5: AI 분석 게이트 (핵심)

**5-1. "첫 스캔 Full Pro" 로직**
```python
# backend/app/api/routes/analyze.py 수정
@router.post("/analyze")
async def analyze_vulnerabilities(
    req: AnalyzeRequest,
    current_user=Depends(get_current_user),  # 선택적 인증
):
    """
    AI 분석 권한 체크:
    1. Pro 구독자 → 무조건 허용
    2. 첫 스캔 (first_scan_used=False) → 허용 + first_scan_used=True 업데이트
    3. 그 외 → 403 + upgrade_required
    """
    user_id = current_user.id if current_user else None

    if current_user:
        user_data = await supabase.get_user(user_id)

        if user_data["plan"] == "pro":
            pass  # 허용
        elif not user_data["first_scan_used"]:
            # 첫 스캔 무료 체험
            await supabase.update_user(user_id, {"first_scan_used": True})
        else:
            # 업그레이드 필요
            raise HTTPException(
                status_code=403,
                detail={"code": "upgrade_required", "message": "Pro subscription required"}
            )
    else:
        # 비로그인: first_scan은 세션/쿠키로 처리 (또는 로그인 유도)
        # 가장 단순한 구현: 비로그인은 AI 분석 불가 → 로그인 유도
        raise HTTPException(
            status_code=401,
            detail={"code": "login_required", "message": "Sign in to use AI analysis"}
        )
```

**5-2. 프론트엔드 AI 분석 버튼 게이트**
```typescript
// components/trust/dashboard/VulnerabilityList.tsx 수정
// "AI 분석" 버튼 클릭 핸들러:
// - 비로그인 → LoginModal 표시 ("GitHub으로 로그인하면 첫 스캔 AI 분석 무료")
// - Free (first_scan_used=true) → UpgradeModal 표시
// - Pro → 기존 analyzeVulnerabilities() 호출
```

**5-3. 로그인 유도 모달**
```typescript
// components/trust/LoginModal.tsx (신규)
// "AI 분석을 보려면 로그인하세요"
// 헤드라인: "첫 번째 스캔은 AI 분석이 무료예요"
// GitHub 로그인 버튼 (원클릭)
// 작은 글씨: "신용카드 불필요 · 영구 무료 티어 제공"
```

#### Week 6: 나머지 게이트 + 전환 UX

**6-1. 예약 스캔 게이트**
```typescript
// components/trust/dashboard/ScheduleSection.tsx
// Pro가 아닌 경우: "Scheduled scans are a Pro feature"
// + 현재 예약 스캔이 얼마나 유용한지 미리보기 (잠긴 UI)
// + "Pro로 업그레이드" 버튼
```

**6-2. 내보내기 게이트**
```typescript
// components/trust/dashboard/ExportPanel.tsx
// PDF/CSV 버튼에 잠금 아이콘 + hover 시 "Pro 전용"
```

**6-3. 스캔 횟수 제한**
```python
# backend/app/api/routes/scan.py
# user_id 기준 오늘 스캔 횟수 확인
# Free: URL 3회, GitHub 1회
# Pro: 무제한
# 초과 시: 429 + retry_after = 자정까지 남은 초
```

**6-4. 업그레이드 완료 후 축하 경험**
```typescript
// 결제 완료 → ?checkout=success
// 풀스크린 축하 애니메이션 (confetti)
// "Pro Member가 되셨습니다 🎉"
// "이제 AI 분석 + 예약 스캔을 무제한 사용하세요"
// 바로 스캔 시작하기 버튼
```

---

### Phase 4: 구독 관리 + 이탈 방지 (Week 7-8)

**7-1. 구독 관리 페이지 `/account`**
```typescript
// app/account/page.tsx (신규)
// - 현재 플랜 표시 (Free / Pro Monthly / Pro Yearly)
// - 다음 청구일 표시
// - "구독 관리" 버튼 → Stripe Customer Portal 리다이렉트
// - "플랜 업그레이드" (Free일 때)
// - 사용량 통계: 이번 달 스캔 횟수, AI 분석 횟수
```

**7-2. 취소 방지 플로우 (Cancel Flow)**
```
Stripe Customer Portal에서 취소 시도
  → Stripe가 취소 이유 수집 (내장 기능)
  → 취소 확정 후 이메일:
     "Pro 멤버십이 {종료일}에 만료됩니다.
      마음이 바뀌셨다면 {복구 링크}를 클릭하세요."
```

**7-3. 만료 예정 알림 이메일**
```python
# backend 스케줄러에 추가
# subscriptions.current_period_end 가 7일 후인 Pro 유저에게
# "멤버십이 7일 후 갱신됩니다" 이메일 (Resend API)
# 연간 플랜은 30일 전 알림
```

---

### Phase 5: 그로스 채널 구현 (Week 9-12)

**8-1. GitHub Action 배포**
```typescript
// .github/actions/trust-scan/action.yml 업데이트 (기존 파일 있음)
// API Key 기반 인증 (Pro 유저가 Settings에서 API Key 발급)
// PR 코멘트에 스캔 결과 자동 작성
// Free: 기본 결과만, Pro: AI 분석 포함
```

**8-2. 배지 바이럴 최적화**
```typescript
// 배지 클릭 → trust-security.vercel.app/?ref=badge&from={scan_id}
// ref 파라미터 추적: 어느 레포에서 얼마나 클릭되는지
// 상위 10개 배지 레포 → 개인적 아웃리치 (별도 혜택 제공)
// 배지 디자인 A/B 테스트: 점수 표시 형식 (Shield badge vs Custom)
```

**8-3. SEO 콘텐츠 허브**
```
/blog/what-is-xss → XSS 설명 + "지금 내 사이트 스캔해보기"
/blog/top-10-indie-dev-security-mistakes → 바이럴 잠재력
/compare/trust-vs-detectify → 경쟁사 비교 (전환 의도 높은 키워드)
/compare/trust-vs-snyk → 동일
/tools/security-checklist → 무료 도구로 Trust 인지도 확보
```

---

## 8. 성공 지표 & KPI

### 8.1 북극성 지표 (North Star Metric)

```
주간 AI 분석 실행 횟수 (Weekly AI Analyses Run)
→ 이 숫자가 올라가면 스캔 수, 전환율, 리텐션이 모두 올라감
→ 이 숫자가 내려가면 제품 문제 또는 마케팅 문제
```

### 8.2 월별 KPI 목표

| 지표 | Month 1 | Month 2 | Month 3 | Month 6 |
|------|---------|---------|---------|---------|
| 총 스캔 수 | 500 | 1,500 | 3,000 | 10,000 |
| 가입자 수 | 100 | 300 | 600 | 2,000 |
| Pro 전환 | 10명 | 30명 | 70명 | 250명 |
| MRR | $99 | $297 | $693 | $3,000 |
| 배지 발급 수 | 50 | 150 | 400 | 1,500 |
| 배지 클릭 전환율 | 5% | 7% | 10% | 12% |
| Free→Pro 전환율 | 10% | 10% | 12% | 13% |
| Pro 월 이탈률 | - | 10% | 8% | 5% |

### 8.3 퍼널 지표

```
랜딩 페이지 방문
    → 스캔 시작 (목표: 40% CVR)
    → 스캔 완료 (목표: 85% 완료율)
    → AI 분석 클릭 (목표: 60% 클릭)
    → 로그인 (목표: 40% 전환)
    → Pro 결제 (목표: 15% 전환)
```

### 8.4 제품 건강 지표

| 지표 | 목표값 | 측정 방법 |
|------|--------|----------|
| 스캔 완료율 | > 85% | (completed / started) |
| AI 분석 성공률 | > 95% | (analyzed / attempted) |
| 평균 스캔 시간 | < 45초 | DB timestamps |
| API p99 레이턴시 | < 3초 | Cloud Run 모니터링 |
| 월간 업타임 | > 99.5% | UptimeRobot |

---

## 9. 리스크 분석

| 리스크 | 확률 | 영향 | 대응 방안 |
|--------|------|------|----------|
| **Nuclei 오탐 (False Positive)** | 높음 | 높음 | AI 분석에서 "이것은 확인이 필요한 취약점입니다" 명시. 신뢰도 점수 표시. |
| **Cloud Run 비용 급등** | 중간 | 높음 | 스캔 타임아웃 엄격 관리. 사용량 기반 알림 설정 ($50, $100 트리거). |
| **Stripe 계정 정지** | 낮음 | 매우 높음 | 초기부터 정확한 비즈니스 정보 입력. 환불 정책 명시. 고위험 국가 카드 필터링. |
| **경쟁사 무료화** | 중간 | 중간 | 한국어 AI 분석 + UX 차별화 유지. 커뮤니티 로열티 구축. |
| **Anthropic API 비용** | 중간 | 중간 | AI 캐시 시스템 이미 구현됨 (template_id 기준 캐시). Pro 전환 전에 비용 분석. |
| **Nuclei 라이선스 변경** | 낮음 | 높음 | MIT 라이선스 주기적 확인. 대안: OpenVAS, Nikto. |
| **GDPR/개인정보** | 낮음 | 높음 | 스캔 대상 URL만 처리, 개인정보 비수집. Privacy Policy 법률 검토. |

### 비용 추정 (MRR $3,000 시점)

```
Cloud Run (스캔 서버): ~$150/월
  (250 Pro 유저 × 평균 10스캔/월 × 평균 0.5분/스캔 = 1,250 CPU분)

Supabase: ~$25/월 (Pro 플랜)
Claude API: ~$200/월
  (1,250스캔 × AI분석 × 약 2,000 토큰 × $0.008/1K)
Resend (이메일): ~$20/월
Vercel Pro: $20/월
Stripe 수수료: $90/월 (MRR의 3%)
도메인/기타: $10/월

총 비용: ~$515/월
MRR: $3,000
영업이익: ~$2,485/월 (83% 마진)
```

---

## 10. 예산 계획

### 초기 투자 (0원 목표)

| 항목 | 비용 | 비고 |
|------|------|------|
| Stripe 설정 | $0 | 수수료는 매출에서 차감 |
| Supabase (현재 Free) | $0 | 유저 1만명까지 Free |
| Vercel (현재 Pro) | $20/월 | 이미 사용 중 |
| Cloud Run | ~$30/월 | 현재 스케일 기준 |
| 광고 | $0 | 오가닉 퍼스트 전략 |
| **합계** | **~$50/월** | MRR $500 달성 전까지 |

### 마케팅 예산 (MRR $1,000 달성 후)

```
Month 4+:
- Indie Hackers 스폰서십: $200/월 (ROI 측정 후 조정)
- Twitter/X 유료 프로모션: $100/월 (테스트)
- 콘텐츠 제작 도구: $50/월
합계: ~$350/월 (MRR의 35% 이내 유지)
```

---

## 부록: 구현 체크리스트

### Phase 1 체크리스트 (Auth)
- [ ] Supabase GitHub OAuth 설정
- [ ] public.users / subscriptions 테이블 마이그레이션
- [ ] auth.users 트리거 (자동 프로필 생성)
- [ ] 백엔드 JWT 검증 미들웨어
- [ ] scans 테이블에 user_id 컬럼 추가
- [ ] AuthButton 컴포넌트 (로그인/아바타)
- [ ] Vercel 환경변수 추가

### Phase 2 체크리스트 (Stripe)
- [ ] Stripe 계정 + 제품 생성
- [ ] LAUNCH2026 쿠폰 생성 (max_redemptions=100)
- [ ] Customer Portal 설정
- [ ] 백엔드 billing.py 라우터
- [ ] Stripe Webhook 엔드포인트
- [ ] deploy-backend.yml Stripe 환경변수 추가
- [ ] UpgradeModal 컴포넌트
- [ ] useSubscription 훅

### Phase 3 체크리스트 (게이트)
- [ ] AI 분석 권한 체크 로직
- [ ] "첫 스캔 Full Pro" 구현
- [ ] LoginModal 컴포넌트
- [ ] 스캔 횟수 제한 (일일 3회)
- [ ] 예약 스캔 게이트
- [ ] 내보내기 게이트
- [ ] 결제 완료 축하 UI

### Phase 4 체크리스트 (구독 관리)
- [ ] /account 페이지
- [ ] 취소 예정 알림 이메일
- [ ] 갱신 알림 이메일

### Phase 5 체크리스트 (그로스)
- [ ] GitHub Action 업데이트
- [ ] 배지 클릭 트래킹
- [ ] SEO 블로그 첫 포스트 3개
- [ ] Product Hunt 제출
