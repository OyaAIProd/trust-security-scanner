"""
Trust Backend Claude Analyzer Service
AI-powered vulnerability analysis using Claude API
"""

import asyncio
import json
from typing import Optional

import anthropic

from app.config import get_settings
from app.logging_config import get_logger

logger = get_logger(__name__)
from app.models.schemas import (
    VulnerabilityCategory,
    FixComplexity,
    AIAnalysisResult,
)
from app.services.supabase_client import get_supabase_service


SYSTEM_PROMPT = """You are a cybersecurity expert. Analyze Nuclei scan results to:
1. Explain each vulnerability's severity and impact in a way beginners can understand
2. Provide concrete fix code examples (Before/After)
3. Offer step-by-step remediation guidance

IMPORTANT: You MUST always respond in English, regardless of the target URL or context.

You MUST respond ONLY in the following JSON format:
{
  "description": "Vulnerability description (2-3 sentences)",
  "impact": "Impact scope and potential damage",
  "category": "api_leak | exposure | misconfig | cve | privacy_risk",
  "before_code": "Vulnerable code example",
  "after_code": "Fixed code example",
  "fix_steps": ["Step 1", "Step 2", "Step 3"],
  "fix_complexity": "simple | moderate | complex",
  "references": ["Reference links"]
}

IMPORTANT: Return only valid JSON. Do not include any other text. All text values MUST be in English."""

# Cache version — increment to invalidate all cached analyses (e.g. after prompt language change)
CACHE_VERSION = "v2"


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
        cache_key = f"{CACHE_VERSION}:{template_id}"

        # Check cache first
        if use_cache:
            cached = await self.supabase.get_cached_analysis(cache_key)
            if cached:
                logger.info("cache_hit", template_id=template_id, cache_key=cache_key)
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
            logger.info("claude_api_success", template_id=template_id, response_length=len(response_text))
            analysis = self._parse_analysis_response(response_text)

            # Cache the result
            if use_cache and analysis:
                await self.supabase.save_cached_analysis(cache_key, analysis)

            return analysis

        except Exception as e:
            logger.error("claude_api_failed",
                         template_id=template_id,
                         error=str(e),
                         error_type=type(e).__name__)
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
            "Analyze the following security vulnerability:",
            "",
            f"**Template ID**: {vulnerability.get('template_id', 'unknown')}",
            f"**Vulnerability Name**: {vulnerability.get('name', 'unknown')}",
            f"**Severity**: {vulnerability.get('severity', 'unknown')}",
            f"**Matched At**: {vulnerability.get('matched_at', 'N/A')}",
        ]

        # Add extracted results if available
        extracted = vulnerability.get("extracted_results", [])
        if extracted:
            prompt_parts.append(f"**Extracted Data**: {', '.join(str(e) for e in extracted)}")

        # Add description if available
        description = vulnerability.get("description", "")
        if description:
            prompt_parts.append(f"**Nuclei Description**: {description}")

        # Add tags if available
        tags = vulnerability.get("tags", [])
        if tags:
            prompt_parts.append(f"**Tags**: {', '.join(tags)}")

        prompt_parts.extend([
            "",
            "Provide the analysis result for the above vulnerability in JSON format.",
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
                "description": data.get("description", "Analysis failed"),
                "impact": data.get("impact", "Unknown"),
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
                "impact": "Failed to parse analysis result.",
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
            "description": f"This is a {vulnerability.get('name', 'unknown')} security issue. Severity level: {severity}.",
            "impact": "An attacker could potentially exploit this vulnerability.",
            "category": category,
            "before_code": "// Review the vulnerable code",
            "after_code": "// Apply the fixed code",
            "fix_steps": [
                "Identify the vulnerability location",
                "Apply the recommended fix",
                "Re-scan after applying the fix"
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
