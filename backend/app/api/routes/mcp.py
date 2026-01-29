"""
Trust MCP HTTP Endpoint
Provides MCP (Model Context Protocol) over HTTP transport.

Install with one command:
  claude mcp add --transport http trust-security "https://trust-backend-knnd76vaqq-du.a.run.app/mcp"
"""

import re

from fastapi import APIRouter
from mcp.server.fastmcp import FastMCP

import httpx


# Initialize FastMCP server with relaxed transport security for public access
from mcp.server.fastmcp.server import TransportSecuritySettings

mcp_server = FastMCP(
    name="trust-security",
    instructions="Trust Security Scanner - AI-powered vulnerability detection for code and websites",
    streamable_http_path="/",  # Mount at root since FastAPI mounts at /mcp
    stateless_http=True,  # Enable stateless mode for better scalability
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=False,  # Disable for public access
        allowed_hosts=["*"],  # Allow all hosts
        allowed_origins=["*"],  # Allow all origins
    ),
)

# Trust Backend API URL
API_BASE_URL = "https://trust-backend-knnd76vaqq-du.a.run.app"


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

@mcp_server.tool()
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
                return f"""🔍 Security scan started!

Scan ID: {data.get('scan_id')}
Target: {url}
Mode: {mode}

Use get_scan_result with the scan ID to check results."""
            return f"Error: {response.text}"
    except Exception as e:
        return f"Error: {str(e)}"


@mcp_server.tool()
async def check_secrets(code: str, filename: str = "code") -> str:
    """
    Scan code for exposed API keys, tokens, passwords, and credentials.

    Args:
        code: The code to scan for secrets
        filename: Optional filename for context
    """
    findings = scan_secrets(code)

    if not findings:
        return "✅ No secrets detected! The code appears clean."

    result = f"🚨 {len(findings)} potential secret(s) detected!\n\n"
    for f in findings:
        icon = "🔴" if f["severity"] == "critical" else "🟠"
        result += f"{icon} {f['type'].replace('_', ' ').title()} (Line {f['line']})\n"

    result += "\n💡 Fix: Move secrets to environment variables"
    return result


@mcp_server.tool()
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
        return "✅ No security issues detected!"

    all_findings.sort(key=lambda x: 0 if x["severity"] == "critical" else 1)

    result = f"🔒 {len(all_findings)} security issue(s) found:\n\n"
    for f in all_findings:
        icon = "🔴" if f["severity"] == "critical" else "🟠"
        result += f"{icon} {f['type'].replace('_', ' ').title()} (Line {f['line']})\n   {f['message']}\n\n"

    return result


@mcp_server.tool()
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
                return f"⏳ Scan in progress ({status})... Check again shortly."

            if status == "completed":
                score = data.get("score", 0)
                grade = data.get("grade", "N/A")
                vulns = data.get("vulnerabilities", [])

                emoji = {"A": "🏆", "B+": "✨", "B": "👍", "C": "⚠️", "D": "🔶", "F": "🚨"}.get(grade, "❓")

                result = f"""🔍 Scan Results

Score: {score}/100 {emoji} Grade {grade}
Vulnerabilities: {len(vulns)}

"""
                for v in vulns[:5]:
                    sev = v.get("severity", "info")
                    icon = {"critical": "🔴", "high": "🟠", "medium": "🟡"}.get(sev, "🔵")
                    result += f"{icon} {v.get('name', 'Unknown')} [{sev.upper()}]\n"

                if len(vulns) > 5:
                    result += f"\n...and {len(vulns) - 5} more"

                return result

            return f"❌ Scan failed: {data.get('error', 'Unknown error')}"
    except Exception as e:
        return f"Error: {str(e)}"


@mcp_server.tool()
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
            return f"""🔧 Fix for {vulnerability_type}

Solution: {solution}

Example:
```
{example}
```"""

    return f"""🔧 For {vulnerability_type}:

1. Consult OWASP guidelines
2. Use the Trust dashboard for detailed recommendations
3. Consider security code review"""


# ============================================================================
# FastAPI Router (for MCP info endpoint)
# ============================================================================

router = APIRouter(tags=["MCP"])


@router.get("/mcp-info")
async def mcp_info():
    """MCP server information and installation instructions"""
    return {
        "name": "trust-security",
        "version": "1.0.0",
        "protocol": "mcp",
        "transport": "sse",
        "description": "Trust Security Scanner - AI-powered vulnerability detection",
        "tools": ["scan_url", "check_secrets", "analyze_code_security", "get_scan_result", "get_fix_suggestion"],
        "endpoints": {
            "sse": "https://trust-backend-knnd76vaqq-du.a.run.app/mcp/sse",
            "messages": "https://trust-backend-knnd76vaqq-du.a.run.app/mcp/messages/",
        },
        "install": {
            "claude_code": 'claude mcp add --transport sse trust-security "https://trust-backend-knnd76vaqq-du.a.run.app/mcp/sse"',
            "manual": {
                "mcpServers": {
                    "trust-security": {
                        "type": "sse",
                        "url": "https://trust-backend-knnd76vaqq-du.a.run.app/mcp/sse"
                    }
                }
            }
        }
    }


# Get the MCP ASGI app for mounting
def get_mcp_app():
    """Get the FastMCP SSE app for mounting at /mcp"""
    # Use SSE transport with mount_path="/" since we mount at /mcp in main.py
    return mcp_server.sse_app(mount_path="/")
