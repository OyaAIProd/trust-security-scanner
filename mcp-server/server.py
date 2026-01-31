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
    Scan a website URL for security vulnerabilities using Nuclei scanner.

    Args:
        url: The URL to scan (e.g., https://example.com)
        mode: Scan mode - "quick" (fast), "full" (comprehensive), or "critical" (high severity only)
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
    Scan code for exposed API keys, tokens, passwords, and credentials.

    Args:
        code: The code to scan for secrets
        filename: Optional filename for context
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
    Analyze code for SQL injection, XSS, hardcoded credentials, and other vulnerabilities.

    Args:
        code: The code to analyze for security issues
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
    Get results of a previously started URL scan.

    Args:
        scan_id: The scan ID returned from scan_url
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
    Scan a URL and wait for completion with AI analysis results.

    This tool combines scan_url + polling + get_scan_result into one call.
    Perfect for getting immediate security analysis without manual polling.

    Args:
        url: The URL to scan (e.g., https://example.com)
        mode: Scan mode - "quick" (fast), "full" (comprehensive), or "critical" (high severity only)
        timeout: Maximum wait time in seconds (default 300 = 5 minutes)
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
    Get fix suggestions for a specific vulnerability type.

    Args:
        vulnerability_type: Type of vulnerability (e.g., sql_injection, xss, api_key)
        code_context: Optional vulnerable code snippet for context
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
