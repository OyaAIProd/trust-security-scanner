# Trust Security - Growth Roadmap

## V1.0 (Current) - 2026.02.23
해커톤 완성 버전. 핵심 기능 모두 작동하나 사업적 성장 장치 부족.

---

## V1.1 - Global Ready (AI 분석 다국어 대응)
**작업**: SYSTEM_PROMPT 한국어 고정 → Accept-Language 기반 자동 언어 감지
**파일**: `backend/app/services/claude_analyzer.py`
**기대효과**: 글로벌 유저 사용 가능. 현재 한국어 고정으로 해외 유저 100% 이탈 → 0% 언어 장벽

## V1.2 - Landing Clarity (서브헤드라인 + CTA 개선)
**작업**: 헤드라인 아래 서브헤드라인 추가, CTA 버튼 문구 개선
**파일**: `components/trust/landing-view.tsx`
**기대효과**: 첫 방문자 이탈율 20-30% 감소. "이게 뭔데?" → "아, URL 넣으면 보안 스캔해주는 거구나" 3초 인지

## V1.3 - Badge Viral Engine (뱃지 마크다운 원클릭 복사)
**작업**: Badge 생성 후 Markdown/HTML 스니펫 복사 버튼 추가
**파일**: `components/trust/dashboard/BadgeSection.tsx`
**기대효과**: GitHub README 삽입율 10x 증가. 뱃지 하나당 월 50-200 노출 → 오가닉 유입 채널

## V1.4 - Share Nudge (A등급 축하 + 공유 넛지)
**작업**: 스캔 결과 A등급 시 축하 모달 + SNS 공유 CTA 자동 표시
**파일**: `components/trust/dashboard-view.tsx`
**기대효과**: 공유 전환율 3-5x 증가. 감정 고조 순간 캡처 → OG 이미지로 바이럴

## V1.5 - SEO Foundation (구조화 데이터 + 리포트 sitemap)
**작업**: JSON-LD 스키마(SoftwareApplication, FAQPage), 동적 리포트 sitemap 추가
**파일**: `app/layout.tsx`, `app/sitemap.ts`, `app/pricing/page.tsx`
**기대효과**: 검색 리치 스니펫 노출, 스캔 리포트 인덱싱 → SEO 유입 채널 개통

## V1.6 - Free AI Preview (무료 AI 분석 미리보기)
**작업**: Free 유저에게 상위 2개 취약점 AI 분석 무료 제공 + 나머지 blur 처리
**파일**: `components/trust/dashboard-view.tsx`, `lib/subscription.ts`
**기대효과**: Aha Moment 도달율 극적 향상 → Free→Pro 전환율 2-3x 증가 (3-4% → 8-12%)

---

## 각 버전별 커밋 규칙
- 커밋 메시지: `V1.X: [제목] - [기대효과 한줄]`
- 모든 변경은 기존 코드 패턴/스타일 유지
- 새 파일 최소화, 기존 파일 편집 우선
