# Trust Security - Growth Roadmap

## V1.0 - Hackathon Complete (2026.02.23)
해커톤 완성 버전. 핵심 기능 모두 작동하나 사업적 성장 장치 부족.
- `git tag v1.0`

---

## V1.1 - Global Ready ✅
**작업**: SYSTEM_PROMPT 한국어 → 영어 전환 (글로벌 대응)
**파일**: `backend/app/services/claude_analyzer.py`
**커밋**: `V1.1: Global Ready - AI analysis i18n (Korean → English)`
**기대효과**: 글로벌 유저 사용 가능. 한국어 고정 → 영어 기본으로 해외 시장 진출 장벽 제거

## V1.2 - Landing Clarity ✅
**작업**: 서브헤드라인 추가 + CTA "Scan Now" → "Start Free Scan"
**파일**: `components/trust/landing-view.tsx`
**커밋**: `V1.2: Landing Clarity - add subheadline + improve CTA`
**기대효과**: 첫 방문자 이탈율 20-30% 감소. 3초 내 서비스 이해

## V1.3 - Badge Viral Engine ✅
**작업**: Badge Markdown/HTML 원클릭 복사 버튼 추가
**파일**: `components/trust/dashboard/BadgeSection.tsx`
**커밋**: `V1.3: Badge Viral Engine - add markdown/HTML one-click copy`
**기대효과**: GitHub README 삽입율 10x 증가 → 뱃지당 월 50-200 노출 → 오가닉 유입

## V1.4 - Share Nudge ✅
**작업**: A등급 달성 시 축하 모달 + X/LinkedIn 공유 CTA
**파일**: `components/trust/dashboard-view.tsx`
**커밋**: `V1.4: Share Nudge - A-grade celebration modal + social sharing`
**기대효과**: SNS 공유 전환율 3-5x 증가. 감정 고조 순간 캡처 → OG 이미지 바이럴

## V1.5 - SEO Foundation ✅
**작업**: JSON-LD 스키마 (SoftwareApplication, FAQPage) + sitemap 확장
**파일**: `app/layout.tsx`, `app/sitemap.ts`, `app/pricing/page.tsx`
**커밋**: `V1.5: SEO Foundation - JSON-LD schemas + expanded sitemap`
**기대효과**: 구글 리치 스니펫 노출, SEO 유입 채널 개통

## V1.6 - Conversion Boost ✅
**작업**: Free 유저 AI 분석 2개 무료 제공 + 소프트 페이월 배너
**파일**: `components/trust/dashboard-view.tsx`
**커밋**: `V1.6: Conversion Boost - free AI analysis preview (2 free)`
**기대효과**: Free→Pro 전환율 2-3x 증가. 핵심 가치 체험 후 업그레이드 유도

---

## Commit History

```
v1.0    V1.0: Trust Security - Hackathon Complete
aacfa6e V1.1: Global Ready - AI analysis i18n (Korean → English)
2d42c17 V1.2: Landing Clarity - add subheadline + improve CTA
4df1dcf V1.3: Badge Viral Engine - add markdown/HTML one-click copy
73fd670 V1.4: Share Nudge - A-grade celebration modal + social sharing
41bc523 V1.5: SEO Foundation - JSON-LD schemas + expanded sitemap
93690fd V1.6: Conversion Boost - free AI analysis preview (2 free)
f938f89 V1.7: i18n Hardening - enforce English AI responses + cache invalidation
```

## V1.7 - i18n Hardening ✅
**작업**: AI 분석 프롬프트에 영어 강제 지시 추가 + 캐시 버전 관리로 기존 한국어 캐시 무효화 + 테스트 fixture 영어 전환
**파일**: `backend/app/services/claude_analyzer.py`, `backend/tests/test_claude_analyzer.py`, `backend/tests/conftest.py`
**커밋**: `V1.7: i18n Hardening - enforce English AI responses + cache invalidation`
**기대효과**: AI 분석 결과가 100% 영어로 출력. 글로벌 유저 경험 일관성 확보. 기존 한국어 캐시 자동 무효화

## V1.8 - Smart Fallback Analysis ✅
**작업**: Claude API 장애/크레딧 소진 시에도 취약점별 맞춤 Before/After 코드 예시 제공하는 지능형 폴백 시스템 구축
**파일**: `backend/app/services/claude_analyzer.py`, `backend/tests/test_claude_analyzer.py`
**커밋**: `V1.8: Smart Fallback - template-specific analysis when API unavailable`
**기대효과**: API 크레딧 없이도 SQLi, XSS, CORS, 헤더 누락 등 주요 취약점에 실제 코드 예시 제공. 유저 경험 단절 방지

## V1.9 - UX Polish ✅
**작업**: fix_steps 표시 조건 완화, 무료 분석 카운터 새로고침 우회 방지, 드롭다운 외부 클릭 닫기, 배지 섹션 score≥70으로 확대, 접근성(aria-label), 한글 주석 정리
**파일**: `VulnerabilityList.tsx`, `dashboard-view.tsx`, `ExportPanel.tsx`, `BadgeSection.tsx`, `UpgradeModal.tsx`, `subscription.ts`, `claude_analyzer.py`
**커밋**: `V1.9: UX Polish - fix_steps display, dropdown close, badge threshold`
**기대효과**: UX 완성도 향상. 무료 분석 우회 차단. 배지 노출 확대로 바이럴 기회 증가

## V2.0 - MCP Server Overhaul ✅
**작업**: MCP 서버 전면 고도화 — Repo 스캔 지원, 패턴 확장, 아키텍처 개선, 가이드 개편
**파일**: `mcp-server/server.py`, `components/trust/mcp-view.tsx`, `.github/workflows/deploy-mcp.yml`
**주요 변경**:
- 신규 도구 3종: `scan_repo_and_wait`, `scan_repo`, `get_repo_scan_result` (GitHub 리포 스캔 MCP 지원)
- Secret 패턴 12개 → 20개 (AWS, Supabase, Twilio, Mailgun, JWT, DB URL 등 추가)
- SAST 패턴 4개 → 17개 (command injection, path traversal, pickle/yaml deserialization, weak crypto 등)
- httpx 싱글턴 커넥션 풀 적용 (매 요청마다 새 클라이언트 생성 → 재사용)
- Cloud Run timeout 60s → 600s, memory 256Mi → 512Mi (scan_and_wait 안정성 확보)
- `get_fix_suggestion` 제거 (AI 분석으로 완전 대체)
- 출력 포맷 개선 (IDE/CLI 환경에서 깔끔한 구조적 리포트)
- MCP 가이드 페이지 개편 (카테고리별 도구 분류, v2.0 배지, 8 tools 안내)
**기대효과**: MCP 기반 보안 스캐닝 퍼스트무버 포지셔닝. URL+Repo 양축 스캔 지원으로 AI IDE 생태계 완전 커버

## V2.1 - Repo Scan V2 ✅
**작업**: Repo 스캔 고도화 — 중복 제거, 가중 점수, AI 분석 (before/after 코드), 스코어 브레이크다운
**파일**: `backend/app/api/routes/repo_scan.py`, `backend/app/services/`, `components/trust/dashboard-view.tsx`
**주요 변경**:
- Semgrep + Gitleaks + npm audit 통합 스캔
- 취약점별 AI 분석: 근본 원인 + before_code / after_code / fix_steps
- 가중 점수 시스템 (Critical: -15, High: -10, Medium: -5, Low: -2)
- Score Breakdown UI (Secrets, SAST, SCA 카테고리별)
**기대효과**: 리포 스캔의 실질적 가치 제공. AI 수정 코드로 개발자 액션 유도

## V2.2 - Auto-Fix PR ✅
**작업**: AI 분석된 취약점을 원클릭으로 GitHub Fix PR 생성
**파일**: `backend/app/api/routes/github.py`, `backend/app/services/github_service.py`, `components/trust/dashboard/CreateFixPRModal.tsx`
**주요 변경**:
- GitHub OAuth 연동 (repo scope)
- Fix PR 모달: AI 분석 → GitHub 연결 확인 → PR 생성 플로우
- 스마트 코드 매칭: exact → whitespace-normalized → line-based
- package.json 버전 업데이트 (semver prefix 보존)
- Pro-only 기능 게이팅
**기대효과**: 취약점 발견 → 수정까지 원스톱. 개발자 워크플로우에 완벽 통합

## V2.3 - Report Share & Auto-Detect ✅
**작업**: 리포트 URL 공유 시 scan type 자동 감지 + Share URL에 type=repo 포함
**파일**: `app/report/[scanId]/report-client.tsx`, `components/trust/dashboard-view.tsx`
**기대효과**: 공유 URL 새로고침 시 "Report Not Found" 문제 해결

---

## Next Steps (Future)
- V2.4: MCP Resources (scan history, project security posture)
- V2.5: 완료 알림(지금 스캔이 오래걸리니까, 다 되면 알림 -> 어떻게 알림 제공하는게 가장 좋을지.)
- V2.6: Server-side scan history + email digest notifications
- V2.7: GitHub Action for CI/CD auto-scan
- V2.8: Scheduled scans (daily/weekly auto-check)
- V3.0: Team Plan ($29/seat) for startup teams
