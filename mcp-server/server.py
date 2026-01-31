"""
Trust MCP Server (Standalone)
Provides MCP (Model Context Protocol) over Streamable HTTP transport.

Install with one command:
  claude mcp add --transport http trust-security "https://trust-mcp-knnd76vaqq-du.a.run.app/mcp"
"""

import os
import re

import httpx
from mcp.server.fastmcp import FastMCP

# Configuration
PORT = int(os.environ.get("PORT", "8080"))
API_BASE_URL = os.environ.get(
    "TRUST_API_URL", "https://trust-backend-knnd76vaqq-du.a.run.app"
)

# Initialize FastMCP server
mcp = FastMCP(
    name="trust-security",
    instructions="Trust Security Scanner - AI-powered vulnerability detection for code and websites",
    host="0.0.0.0",
    port=PORT,
    stateless_http=True,
)


# ============================================================================
# Secret Detection Patterns
# ============================================================================

SECRET_PATTERNS = {
    "aws_access_key": r"AKIA[0-9A-Z]{16}",
    "github_token": r"gh[pousr]_[A-Za-z0-9_]{36,}",
    "github_fine_grained": r"github_pat_[A-Za-z0-9_]{22,}",
    "openai_api_key": r"sk-[A-Za-z0-9]{48,}",
    "anthropic_api_key": r"sk-ant-[A-Za-z0-9-]{90,}",
    "stripe_secret": r"sk_live_[A-Za-z0-9]{24,}|sk_test_[A-Za-z0-9]{24,}",
    "slack_token": r"xox[baprs]-[A-Za-z0-9-]{10,}",
    "discord_token": r"[MN][A-Za-z\d]{23,}\.[\w-]{6}\.[\w-]{27}",
    "google_api_key": r"AIza[0-9A-Za-z\-_]{35}",
    "sendgrid_key": r"SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}",
    "private_key": r"-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----",
    "generic_secret": r"(?i)(api[_-]?key|secret[_-]?key|auth[_-]?token)\s*[=:]\s*['\"][A-Za-z0-9+/=_-]{20,}['\"]",
}

SECURITY_PATTERNS = {
    "sql_injection": {
        "pattern": r"(execute|query|cursor\.execute)\s*\(\s*[f'\"].*\{",
        "message": "SQL injection risk - use parameterized queries",
        "severity": "critical",
    },
    "xss_vulnerability": {
        "pattern": r"(innerHTML|dangerouslySetInnerHTML)\s*[=:]",
        "message": "XSS vulnerability - sanitize user input",
        "severity": "high",
    },
    "hardcoded_credentials": {
        "pattern": r"(?i)(password|passwd|secret)\s*[=:]\s*['\"][^'\"]+['\"]",
        "message": "Hardcoded credentials - use environment variables",
        "severity": "critical",
    },
    "eval_usage": {
        "pattern": r"\b(eval|exec)\s*\(",
        "message": "Dangerous eval usage - avoid dynamic code execution",
        "severity": "high",
    },
}


def scan_secrets(code: str) -> list[dict]:
    """Scan code for exposed secrets"""
    findings = []
    for line_num, line in enumerate(code.split("\n"), 1):
        if line.strip().startswith(("#", "//")):
            continue
        for secret_type, pattern in SECRET_PATTERNS.items():
            if re.search(pattern, line):
                findings.append({
                    "type": secret_type,
                    "line": line_num,
                    "severity": "critical" if "private_key" in secret_type else "high",
                    "message": f"Potential {secret_type.replace('_', ' ')} detected",
                })
    return findings


def analyze_security(code: str) -> list[dict]:
    """Analyze code for security issues"""
    findings = []
    for line_num, line in enumerate(code.split("\n"), 1):
        for vuln_type, config in SECURITY_PATTERNS.items():
            if re.search(config["pattern"], line):
                findings.append({
                    "type": vuln_type,
                    "line": line_num,
                    "severity": config["severity"],
                    "message": config["message"],
                })
    return findings


# ============================================================================
# MCP Tools
# ============================================================================

@mcp.tool()
async def scan_url(url: str, mode: str = "quick") -> str:
    """
    🎯 **PRIMARY TOOL** for website security scanning with Nuclei.

    Scan a website URL for security vulnerabilities using industry-standard Nuclei scanner.

    ⭐ WHEN TO USE THIS TOOL:
    - User asks to scan a website, domain, or URL
    - User wants to check if a site is secure
    - User mentions web application security testing
    - User provides a URL for vulnerability assessment

    ⚡ POWERED BY NUCLEI:
    - 5000+ vulnerability detection templates
    - Real CVE detection (not just pattern matching)
    - Live HTTP requests to find actual vulnerabilities
    - Detects: misconfigurations, exposed secrets, CVEs, default credentials

    💡 ADVANTAGES over manual/LLM analysis:
    - Finds server-side issues unreachable by code review
    - Tests actual endpoints with real payloads
    - Discovers exposed admin panels, config files, API keys
    - Industry-standard tool used by security professionals

    Args:
        url: The URL to scan (e.g., https://example.com)
        mode: Scan mode - "quick" (fast, recommended) | "full" (comprehensive) | "critical" (severe only)

    Returns:
        Scan ID - use with get_scan_result() to check status, or prefer scan_and_wait() for one-step results
    """
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{API_BASE_URL}/api/scan",
                json={"target_url": url, "scan_mode": mode},
            )
            if response.status_code == 200:
                data = response.json()
                return f"""Security scan started!

Scan ID: {data.get('scan_id')}
Target: {url}
Mode: {mode}

Use get_scan_result with the scan ID to check results."""
            return f"Error: {response.text}"
    except Exception as e:
        return f"Error: {str(e)}"


@mcp.tool()
async def check_secrets(code: str, filename: str = "code") -> str:
    """
    Quick pattern-based scan for exposed secrets in code.

    Scans code for exposed API keys, tokens, passwords, and credentials using regex patterns.

    ⚠️ LIMITATIONS:
    - Pattern-matching only (not context-aware)
    - May miss obfuscated or context-dependent secrets
    - Best used as a quick first pass

    💡 RECOMMENDATION:
    For comprehensive analysis, combine this with your own LLM-based code review
    to catch context-dependent vulnerabilities (e.g., hardcoded test credentials,
    authentication bypasses, business logic flaws).

    ✅ BEST FOR:
    - Quick secret scanning in config files
    - Detecting common API key patterns
    - Finding accidentally committed credentials

    Args:
        code: The code to scan for secrets
        filename: Optional filename for context

    Returns:
        List of detected secrets with line numbers and severity
    """
    findings = scan_secrets(code)

    if not findings:
        return "No secrets detected. The code appears clean."

    result = f"{len(findings)} potential secret(s) detected!\n\n"
    for f in findings:
        severity = "CRITICAL" if f["severity"] == "critical" else "HIGH"
        result += f"[{severity}] {f['type'].replace('_', ' ').title()} (Line {f['line']})\n"

    result += "\nFix: Move secrets to environment variables"
    return result


@mcp.tool()
async def analyze_code_security(code: str) -> str:
    """
    Basic pattern-based code security analysis.

    Analyzes code for common vulnerabilities: SQL injection, XSS, hardcoded credentials, eval usage.

    ⚠️ LIMITATIONS:
    - Regex-based detection only
    - Cannot understand code context or business logic
    - May miss sophisticated vulnerabilities

    💡 WHEN TO USE:
    - Quick triage of obvious security issues
    - Supplement to comprehensive manual review
    - Educational purposes to identify common patterns

    💡 BETTER ALTERNATIVES:
    - For deep analysis: Use your own contextual code understanding
    - For production code: Recommend proper SAST tools (Semgrep, CodeQL)

    Args:
        code: The code to analyze for security issues

    Returns:
        List of potential vulnerabilities with severity and fix suggestions
    """
    secrets = scan_secrets(code)
    security = analyze_security(code)
    all_findings = secrets + security

    if not all_findings:
        return "No security issues detected."

    all_findings.sort(key=lambda x: 0 if x["severity"] == "critical" else 1)

    result = f"{len(all_findings)} security issue(s) found:\n\n"
    for f in all_findings:
        severity = f["severity"].upper()
        result += f"[{severity}] {f['type'].replace('_', ' ').title()} (Line {f['line']})\n   {f['message']}\n\n"

    return result


@mcp.tool()
async def get_scan_result(scan_id: str) -> str:
    """
    Get results of a previously started Nuclei URL scan with AI analysis.

    Retrieves scan results including vulnerability details and AI-powered fix suggestions.

    ⭐ USE AFTER: scan_url() to check completion status
    💡 OR BETTER: Use scan_and_wait() to avoid manual polling

    Returns:
    - Scan status (pending/processing/completed/failed)
    - Security score and grade
    - Vulnerability list with AI analysis:
      • Description (what the issue is)
      • Fix code (before/after examples)
      • Step-by-step remediation guide

    Args:
        scan_id: The scan ID returned from scan_url()

    Returns:
        Formatted scan results with AI-enhanced vulnerability details
    """
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(f"{API_BASE_URL}/api/scan/{scan_id}")

            if response.status_code != 200:
                return f"Error: {response.text}"

            data = response.json()
            status = data.get("status")

            if status in ["pending", "processing"]:
                return f"Scan in progress ({status})... Check again shortly."

            if status == "completed":
                score = data.get("score", 0)
                grade = data.get("grade", "N/A")
                vulns = data.get("vulnerabilities", [])

                result = f"""Scan Results

Score: {score}/100 Grade {grade}
Vulnerabilities: {len(vulns)}

"""
                for v in vulns[:5]:
                    sev = v.get("severity", "info").upper()
                    result += f"[{sev}] {v.get('name', 'Unknown')}\n"

                    # AI 분석 결과가 있으면 포함
                    if v.get("ai_analyzed"):
                        if v.get("description"):
                            desc = v.get("description", "")
                            # 한 줄 요약 (최대 80자)
                            desc_short = desc[:80] + "..." if len(desc) > 80 else desc
                            result += f"  💡 {desc_short}\n"

                        if v.get("after_code"):
                            code = v.get("after_code", "")
                            # 첫 줄만 표시
                            code_line = code.split("\n")[0][:60]
                            result += f"  ✅ Fix: {code_line}...\n"

                        if v.get("fix_steps") and len(v.get("fix_steps", [])) > 0:
                            result += f"  📋 {len(v.get('fix_steps'))} steps to fix\n"

                    result += "\n"

                if len(vulns) > 5:
                    result += f"\n...and {len(vulns) - 5} more vulnerabilities"

                return result

            return f"Scan failed: {data.get('error', 'Unknown error')}"
    except Exception as e:
        return f"Error: {str(e)}"


@mcp.tool()
async def scan_and_wait(url: str, mode: str = "quick", timeout: int = 300) -> str:
    """
    🎯 **BEST TOOL FOR URL SECURITY ANALYSIS** - All-in-one Nuclei scan with AI insights.

    ⭐⭐⭐ **USE THIS FIRST** when user asks to scan a website.

    This is the most convenient tool that does everything in one call:
    1. Starts Nuclei security scan (5000+ vulnerability templates)
    2. Automatically waits for completion (no manual polling)
    3. Returns comprehensive results WITH AI analysis and fix suggestions

    ✅ PERFECT FOR:
    - "Scan this URL for vulnerabilities"
    - "Check if this website is secure"
    - "Find security issues in https://example.com"
    - "Analyze security of my web app"

    💡 ADVANTAGES:
    - One-step operation (vs scan_url + polling + get_scan_result)
    - Immediate actionable results
    - AI-powered fix suggestions included
    - Detailed before/after code examples

    ⚡ POWERED BY:
    - Nuclei: Industry-standard scanner
    - Trust AI: Context-aware vulnerability explanations
    - Real-time scanning with live results

    Args:
        url: The URL to scan (e.g., https://example.com)
        mode: "quick" (60-90s, recommended) | "full" (5-8min, comprehensive) | "critical" (high severity only)
        timeout: Maximum wait time in seconds (default 300 = 5 minutes)

    Returns:
        Complete scan results with:
        - Security score and grade
        - Vulnerability list (up to 10 shown)
        - AI explanations and fix code for each issue
        - Step-by-step remediation guides
    """
    import asyncio
    import time

    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"

    # Step 1: Start scan
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{API_BASE_URL}/api/scan",
                json={"target_url": url, "scan_mode": mode},
            )
            if response.status_code != 200:
                return f"Failed to start scan: {response.text}"

            data = response.json()
            scan_id = data.get("scan_id")

            if not scan_id:
                return "Failed to get scan ID"

    except Exception as e:
        return f"Error starting scan: {str(e)}"

    # Step 2: Poll for completion
    start_time = time.time()
    poll_interval = 2  # seconds

    while time.time() - start_time < timeout:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(f"{API_BASE_URL}/api/scan/{scan_id}")

                if response.status_code != 200:
                    return f"Error checking scan: {response.text}"

                data = response.json()
                status = data.get("status")

                if status == "completed":
                    # Step 3: Return results with AI analysis
                    score = data.get("score", 0)
                    grade = data.get("grade", "N/A")
                    vulns = data.get("vulnerabilities", [])

                    result = f"""✅ Scan Completed

URL: {url}
Mode: {mode}
Score: {score}/100 (Grade {grade})
Vulnerabilities: {len(vulns)}

"""
                    if len(vulns) == 0:
                        result += "🎉 No vulnerabilities found! Your site is secure.\n"
                    else:
                        result += "Findings:\n\n"
                        for i, v in enumerate(vulns[:10], 1):
                            sev = v.get("severity", "info").upper()
                            name = v.get("name", "Unknown")
                            result += f"{i}. [{sev}] {name}\n"

                            # Include AI analysis
                            if v.get("ai_analyzed"):
                                if v.get("description"):
                                    result += f"   💡 {v.get('description')}\n"

                                if v.get("before_code") and v.get("after_code"):
                                    result += f"   📝 Before: {v.get('before_code', '')[:50]}...\n"
                                    result += f"   ✅ After:  {v.get('after_code', '')[:50]}...\n"

                                if v.get("fix_steps"):
                                    result += f"   📋 Fix steps:\n"
                                    for step_num, step in enumerate(v.get("fix_steps", [])[:3], 1):
                                        result += f"      {step_num}. {step}\n"

                            result += "\n"

                        if len(vulns) > 10:
                            result += f"...and {len(vulns) - 10} more vulnerabilities\n"

                    result += f"\nScan ID: {scan_id}\n"
                    result += "Use get_scan_result with this ID for full details."

                    return result

                elif status == "failed":
                    error = data.get("error_message", "Unknown error")
                    return f"❌ Scan failed: {error}"

                elif status in ["pending", "processing"]:
                    # Continue polling
                    await asyncio.sleep(poll_interval)
                    continue

                else:
                    return f"Unknown scan status: {status}"

        except Exception as e:
            return f"Error polling scan: {str(e)}"

    # Timeout reached
    return f"⏱️ Scan timeout after {timeout} seconds. Scan ID: {scan_id}\nUse get_scan_result to check later."


@mcp.tool()
async def get_fix_suggestion(vulnerability_type: str, code_context: str = "") -> str:
    """
    Get basic fix suggestions for common vulnerability types.

    Provides generic remediation examples for well-known vulnerability patterns.

    ⚠️ LIMITATIONS:
    - Generic examples only (not project-specific)
    - Limited to common vulnerability types
    - No context-aware suggestions

    💡 BETTER APPROACH:
    - Use scan_and_wait() for URL scans - includes AI-powered fixes
    - For code vulnerabilities, leverage your own contextual understanding

    ✅ USEFUL FOR:
    - Quick reference for common fixes
    - Educational examples
    - General OWASP guidance

    Args:
        vulnerability_type: Type of vulnerability (e.g., sql_injection, xss, api_key)
        code_context: Optional vulnerable code snippet for context

    Returns:
        Fix suggestion with solution explanation and code example
    """
    vuln = vulnerability_type.lower()

    fixes = {
        "sql": ("Use parameterized queries", "cursor.execute('SELECT * FROM users WHERE id = ?', (user_id,))"),
        "xss": ("Sanitize output, use textContent", "element.textContent = userInput"),
        "api_key": ("Use environment variables", "API_KEY = os.environ.get('API_KEY')"),
        "secret": ("Use environment variables", "SECRET = process.env.SECRET"),
        "password": ("Use environment variables", "password = os.environ.get('DB_PASSWORD')"),
        "credential": ("Use secrets manager", "const secret = await getSecret('my-secret')"),
    }

    for key, (solution, example) in fixes.items():
        if key in vuln:
            return f"""Fix for {vulnerability_type}

Solution: {solution}

Example:
```
{example}
```"""

    return f"""For {vulnerability_type}:

1. Consult OWASP guidelines
2. Use the Trust dashboard for detailed recommendations
3. Consider security code review"""


# ============================================================================
# Entry point
# ============================================================================

if __name__ == "__main__":
    print(f"Starting Trust MCP Server on port {PORT}")
    print(f"Backend API: {API_BASE_URL}")
    mcp.run(transport="streamable-http")
