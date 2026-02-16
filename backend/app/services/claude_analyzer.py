"""
Trust Backend Claude Analyzer Service
AI-powered vulnerability analysis using Claude API
"""

import asyncio
import json
from typing import Optional

import anthropic

from app.config import get_settings
from app.models.schemas import (
    VulnerabilityCategory,
    FixComplexity,
    AIAnalysisResult,
)
from app.services.supabase_client import get_supabase_service


SYSTEM_PROMPT = """당신은 보안 전문가입니다. Nuclei 스캔 결과를 분석하여:
1. 각 취약점의 심각도와 영향 범위를 초보자도 이해할 수 있게 설명
2. 구체적인 수정 코드 제시 (Before/After)
3. 단계별 수정 가이드 제공

반드시 아래 JSON 형식으로만 응답하세요:
{
  "description": "취약점 설명 (2-3문장, 한국어)",
  "impact": "영향 범위 (한국어)",
  "category": "api_leak | exposure | misconfig | cve | privacy_risk",
  "before_code": "취약한 코드 예시",
  "after_code": "수정된 코드",
  "fix_steps": ["1단계", "2단계", "3단계"],
  "fix_complexity": "simple | moderate | complex",
  "references": ["참고 링크"]
}

중요: JSON 형식만 반환하세요. 다른 텍스트는 포함하지 마세요."""


class ClaudeAnalyzer:
    """Service for AI-powered vulnerability analysis"""

    def __init__(self):
        settings = get_settings()
        self.client = anthropic.Anthropic(api_key=settings.claude_api_key)
        self.supabase = get_supabase_service()
        self.model = "claude-sonnet-4-20250514"  # Using Sonnet for cost efficiency

    async def analyze_vulnerability(
        self,
        vulnerability: dict,
        use_cache: bool = True
    ) -> dict:
        """
        Analyze a single vulnerability with Claude

        Args:
            vulnerability: Vulnerability data from Nuclei
            use_cache: Whether to use cached results

        Returns:
            Analysis result with description, fix, etc.
        """
        template_id = vulnerability.get("template_id", "unknown")

        # Check cache first
        if use_cache:
            cached = await self.supabase.get_cached_analysis(template_id)
            if cached:
                return cached

        # Build prompt for Claude
        user_prompt = self._build_analysis_prompt(vulnerability)

        try:
            # Call Claude API
            message = await asyncio.to_thread(
                lambda: self.client.messages.create(
                    model=self.model,
                    max_tokens=1500,
                    system=SYSTEM_PROMPT,
                    messages=[
                        {"role": "user", "content": user_prompt}
                    ]
                )
            )

            # Parse response
            response_text = message.content[0].text
            analysis = self._parse_analysis_response(response_text)

            # Cache the result
            if use_cache and analysis:
                await self.supabase.save_cached_analysis(template_id, analysis)

            return analysis

        except Exception as e:
            # Return default analysis on error
            return self._get_default_analysis(vulnerability, str(e))

    async def analyze_batch(
        self,
        vulnerabilities: list[dict],
        use_cache: bool = True
    ) -> list[dict]:
        """
        Analyze multiple vulnerabilities concurrently

        Args:
            vulnerabilities: List of vulnerability data
            use_cache: Whether to use cached results

        Returns:
            List of analysis results (order matches input)
        """
        semaphore = asyncio.Semaphore(5)

        async def _analyze_one(vuln: dict) -> dict:
            async with semaphore:
                try:
                    analysis = await self.analyze_vulnerability(vuln, use_cache)
                except Exception as e:
                    analysis = self._get_default_analysis(vuln, str(e))
                analysis["vulnerability_id"] = vuln.get("id")
                return analysis

        results = await asyncio.gather(*[
            _analyze_one(vuln) for vuln in vulnerabilities
        ])
        return list(results)

    def _build_analysis_prompt(self, vulnerability: dict) -> str:
        """Build the analysis prompt for Claude"""
        prompt_parts = [
            "다음 보안 취약점을 분석해주세요:",
            "",
            f"**템플릿 ID**: {vulnerability.get('template_id', 'unknown')}",
            f"**취약점 이름**: {vulnerability.get('name', 'unknown')}",
            f"**심각도**: {vulnerability.get('severity', 'unknown')}",
            f"**탐지 위치**: {vulnerability.get('matched_at', 'N/A')}",
        ]

        # Add extracted results if available
        extracted = vulnerability.get("extracted_results", [])
        if extracted:
            prompt_parts.append(f"**추출된 데이터**: {', '.join(str(e) for e in extracted)}")

        # Add description if available
        description = vulnerability.get("description", "")
        if description:
            prompt_parts.append(f"**Nuclei 설명**: {description}")

        # Add tags if available
        tags = vulnerability.get("tags", [])
        if tags:
            prompt_parts.append(f"**태그**: {', '.join(tags)}")

        prompt_parts.extend([
            "",
            "위 취약점에 대해 JSON 형식으로 분석 결과를 제공해주세요.",
        ])

        return "\n".join(prompt_parts)

    def _parse_analysis_response(self, response_text: str) -> dict:
        """Parse Claude's response into structured data"""
        try:
            # Try to parse as JSON directly
            # Handle potential markdown code blocks
            text = response_text.strip()
            if text.startswith("```json"):
                text = text[7:]
            if text.startswith("```"):
                text = text[3:]
            if text.endswith("```"):
                text = text[:-3]

            data = json.loads(text.strip())

            # Validate and normalize fields
            return {
                "description": data.get("description", "분석 실패"),
                "impact": data.get("impact", "알 수 없음"),
                "category": self._normalize_category(data.get("category", "exposure")),
                "before_code": data.get("before_code", ""),
                "after_code": data.get("after_code", ""),
                "fix_steps": data.get("fix_steps", []),
                "fix_complexity": self._normalize_complexity(data.get("fix_complexity", "moderate")),
                "references": data.get("references", []),
            }

        except json.JSONDecodeError:
            # Fallback parsing
            return {
                "description": response_text[:500],
                "impact": "분석 결과를 파싱하지 못했습니다.",
                "category": "exposure",
                "before_code": "",
                "after_code": "",
                "fix_steps": [],
                "fix_complexity": "moderate",
                "references": [],
            }

    def _normalize_category(self, category: str) -> str:
        """Normalize category to valid enum value"""
        valid_categories = ["api_leak", "exposure", "misconfig", "cve", "privacy_risk"]
        category_lower = category.lower().replace(" ", "_")

        if category_lower in valid_categories:
            return category_lower
        return "exposure"  # Default

    def _normalize_complexity(self, complexity: str) -> str:
        """Normalize complexity to valid enum value"""
        valid_complexities = ["simple", "moderate", "complex"]
        complexity_lower = complexity.lower()

        if complexity_lower in valid_complexities:
            return complexity_lower
        return "moderate"  # Default

    def _get_default_analysis(self, vulnerability: dict, error: str = "") -> dict:
        """Return default analysis when Claude fails"""
        severity = vulnerability.get("severity", "info").lower()

        # Map severity to category
        if "api" in vulnerability.get("name", "").lower() or "key" in vulnerability.get("name", "").lower():
            category = "api_leak"
        elif "config" in vulnerability.get("name", "").lower():
            category = "misconfig"
        elif "cve" in vulnerability.get("template_id", "").lower():
            category = "cve"
        else:
            category = "exposure"

        return {
            "description": f"이 취약점은 {vulnerability.get('name', '알 수 없는')} 보안 문제입니다. 심각도는 {severity}입니다.",
            "impact": "공격자가 이 취약점을 악용할 수 있습니다.",
            "category": category,
            "before_code": "// 취약한 코드를 확인하세요",
            "after_code": "// 수정된 코드를 적용하세요",
            "fix_steps": [
                "취약점 위치를 확인하세요",
                "권장 수정 사항을 적용하세요",
                "수정 후 다시 스캔하세요"
            ],
            "fix_complexity": "moderate",
            "references": [],
            "_error": error,
        }


# Singleton instance
_claude_analyzer: Optional[ClaudeAnalyzer] = None


def get_claude_analyzer() -> ClaudeAnalyzer:
    """Get or create Claude analyzer instance"""
    global _claude_analyzer
    if _claude_analyzer is None:
        _claude_analyzer = ClaudeAnalyzer()
    return _claude_analyzer
