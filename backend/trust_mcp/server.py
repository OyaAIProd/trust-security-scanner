"""
Trust MCP Server - Security Scanner for AI Assistants
Provides security scanning tools for Claude Code, Claude Desktop, Cursor, etc.
"""

import asyncio
import json
import re
import os
import sys
from typing import Any

import httpx
from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp.types import (
    Tool,
    TextContent,
    CallToolResult,
)


def print_progress(message: str, progress: int = 0, total: int = 100):
    """Print progress to stderr (visible in terminal but not captured by MCP)"""
    bar_length = 30
    filled = int(bar_length * progress / total)
    bar = "█" * filled + "░" * (bar_length - filled)
    sys.stderr.write(f"\r🔍 {message} [{bar}] {progress}%")
    sys.stderr.flush()


def clear_progress():
    """Clear the progress line"""
    sys.stderr.write("\r" + " " * 80 + "\r")
    sys.stderr.flush()


# Trust Backend API URL
API_BASE_URL = os.environ.get("TRUST_API_URL", "https://trust-backend-knnd76vaqq-du.a.run.app")

# Initialize MCP server
server = Server("trust-security")


# Common secret patterns for local code scanning
SECRET_PATTERNS = {
    "aws_access_key": r"AKIA[0-9A-Z]{16}",
    "aws_secret_key": r"[A-Za-z0-9/+=]{40}",
    "github_token": r"gh[pousr]_[A-Za-z0-9_]{36,}",
    "github_fine_grained": r"github_pat_[A-Za-z0-9_]{22,}",
    "openai_api_key": r"sk-[A-Za-z0-9]{48,}",
    "anthropic_api_key": r"sk-ant-[A-Za-z0-9-]{90,}",
    "stripe_key": r"sk_live_[A-Za-z0-9]{24,}|sk_test_[A-Za-z0-9]{24,}",
    "stripe_publishable": r"pk_live_[A-Za-z0-9]{24,}|pk_test_[A-Za-z0-9]{24,}",
    "slack_token": r"xox[baprs]-[A-Za-z0-9-]{10,}",
    "slack_webhook": r"https://hooks\.slack\.com/services/T[A-Z0-9]+/B[A-Z0-9]+/[A-Za-z0-9]+",
    "discord_token": r"[MN][A-Za-z\d]{23,}\.[\w-]{6}\.[\w-]{27}",
    "discord_webhook": r"https://discord(?:app)?\.com/api/webhooks/\d+/[\w-]+",
    "google_api_key": r"AIza[0-9A-Za-z\-_]{35}",
    "firebase_key": r"AAAA[A-Za-z0-9_-]{7}:[A-Za-z0-9_-]{140}",
    "twilio_sid": r"AC[a-f0-9]{32}",
    "twilio_auth": r"[a-f0-9]{32}",
    "sendgrid_key": r"SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}",
    "mailgun_key": r"key-[A-Za-z0-9]{32}",
    "supabase_key": r"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",
    "jwt_token": r"eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*",
    "private_key": r"-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----",
    "password_in_url": r"[a-zA-Z]+://[^:]+:[^@]+@[^/]+",
    "generic_secret": r"(?i)(api[_-]?key|api[_-]?secret|auth[_-]?token|access[_-]?token|secret[_-]?key)\s*[=:]\s*['\"][A-Za-z0-9+/=_-]{16,}['\"]",
}


def scan_code_for_secrets(code: str, filename: str = "unknown") -> list[dict]:
    """Scan code snippet for exposed secrets"""
    findings = []
    lines = code.split("\n")

    for line_num, line in enumerate(lines, 1):
        # Skip comments
        stripped = line.strip()
        if stripped.startswith("#") or stripped.startswith("//") or stripped.startswith("*"):
            continue

        for secret_type, pattern in SECRET_PATTERNS.items():
            matches = re.finditer(pattern, line)
            for match in matches:
                # Mask the secret value
                secret_value = match.group()
                masked = secret_value[:8] + "..." + secret_value[-4:] if len(secret_value) > 12 else "***"

                findings.append({
                    "type": secret_type,
                    "line": line_num,
                    "column": match.start() + 1,
                    "file": filename,
                    "severity": "critical" if "private_key" in secret_type or "password" in secret_type else "high",
                    "masked_value": masked,
                    "context": line.strip()[:100],
                    "message": f"Potential {secret_type.replace('_', ' ')} detected",
                })

    return findings


def analyze_code_security(code: str, language: str = "auto") -> list[dict]:
    """Analyze code for common security issues"""
    findings = []
    lines = code.split("\n")

    # Detect language if auto
    if language == "auto":
        if "import React" in code or "useState" in code:
            language = "javascript"
        elif "def " in code or "import " in code:
            language = "python"
        elif "func " in code or "package " in code:
            language = "go"
        else:
            language = "unknown"

    security_patterns = {
        "sql_injection": {
            "pattern": r"(execute|query|raw|cursor\.execute)\s*\(\s*[f'\"].*(\{|\%s|\+)",
            "message": "Potential SQL injection - use parameterized queries",
            "severity": "critical",
        },
        "xss_vulnerability": {
            "pattern": r"(innerHTML|outerHTML|document\.write|dangerouslySetInnerHTML)\s*[=:]",
            "message": "Potential XSS vulnerability - sanitize user input",
            "severity": "high",
        },
        "hardcoded_credentials": {
            "pattern": r"(?i)(password|passwd|pwd|secret)\s*[=:]\s*['\"][^'\"]+['\"]",
            "message": "Hardcoded credentials detected - use environment variables",
            "severity": "critical",
        },
        "insecure_random": {
            "pattern": r"(Math\.random|random\.random)\s*\(",
            "message": "Insecure random - use cryptographically secure random for security",
            "severity": "medium",
        },
        "eval_usage": {
            "pattern": r"\b(eval|exec|compile)\s*\(",
            "message": "Dangerous eval/exec usage - avoid dynamic code execution",
            "severity": "high",
        },
        "shell_injection": {
            "pattern": r"(os\.system|subprocess\.call|subprocess\.run|shell=True)",
            "message": "Potential shell injection - validate and sanitize inputs",
            "severity": "high",
        },
        "path_traversal": {
            "pattern": r"(open|read|write)\s*\([^)]*\+",
            "message": "Potential path traversal - validate file paths",
            "severity": "high",
        },
        "weak_crypto": {
            "pattern": r"(md5|sha1|DES|RC4)\s*\(",
            "message": "Weak cryptography detected - use SHA-256 or stronger",
            "severity": "medium",
        },
        "cors_wildcard": {
            "pattern": r"Access-Control-Allow-Origin['\"]?\s*[=:]\s*['\"]?\*",
            "message": "CORS wildcard detected - restrict to specific origins",
            "severity": "medium",
        },
        "jwt_none_algorithm": {
            "pattern": r"(alg|algorithm)['\"]?\s*[=:]\s*['\"]?(none|None|NONE)",
            "message": "JWT none algorithm vulnerability",
            "severity": "critical",
        },
    }

    for line_num, line in enumerate(lines, 1):
        for vuln_type, config in security_patterns.items():
            if re.search(config["pattern"], line):
                findings.append({
                    "type": vuln_type,
                    "line": line_num,
                    "severity": config["severity"],
                    "message": config["message"],
                    "context": line.strip()[:100],
                })

    return findings


@server.list_tools()
async def list_tools() -> list[Tool]:
    """List available security scanning tools"""
    return [
        Tool(
            name="scan_url",
            description="Scan a website URL for security vulnerabilities using Nuclei. Waits for scan completion (up to 3 minutes) and returns results directly. Progress is shown in the terminal.",
            inputSchema={
                "type": "object",
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "The URL to scan (e.g., https://example.com)",
                    },
                    "mode": {
                        "type": "string",
                        "enum": ["quick", "full", "critical"],
                        "default": "quick",
                        "description": "Scan mode: quick (fast, essential checks), full (comprehensive), critical (high/critical only)",
                    },
                },
                "required": ["url"],
            },
        ),
        Tool(
            name="check_secrets",
            description="Scan code for exposed API keys, tokens, passwords, and other secrets. Works on code snippets or file contents.",
            inputSchema={
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "The code to scan for secrets",
                    },
                    "filename": {
                        "type": "string",
                        "description": "Optional filename for context in reports",
                    },
                },
                "required": ["code"],
            },
        ),
        Tool(
            name="analyze_code_security",
            description="Analyze code for common security vulnerabilities like SQL injection, XSS, hardcoded credentials, etc.",
            inputSchema={
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "The code to analyze",
                    },
                    "language": {
                        "type": "string",
                        "enum": ["auto", "python", "javascript", "typescript", "go", "java"],
                        "default": "auto",
                        "description": "Programming language (auto-detected if not specified)",
                    },
                },
                "required": ["code"],
            },
        ),
        Tool(
            name="get_scan_result",
            description="Get the results of a previously started URL scan by scan ID",
            inputSchema={
                "type": "object",
                "properties": {
                    "scan_id": {
                        "type": "string",
                        "description": "The scan ID returned from scan_url",
                    },
                },
                "required": ["scan_id"],
            },
        ),
        Tool(
            name="get_fix_suggestion",
            description="Get AI-powered fix suggestions for a specific vulnerability",
            inputSchema={
                "type": "object",
                "properties": {
                    "vulnerability_type": {
                        "type": "string",
                        "description": "Type of vulnerability (e.g., sql_injection, xss, api_key_exposure)",
                    },
                    "code_context": {
                        "type": "string",
                        "description": "The vulnerable code snippet",
                    },
                    "language": {
                        "type": "string",
                        "description": "Programming language of the code",
                    },
                },
                "required": ["vulnerability_type", "code_context"],
            },
        ),
    ]


@server.call_tool()
async def call_tool(name: str, arguments: dict[str, Any]) -> list[TextContent]:
    """Handle tool calls"""

    if name == "scan_url":
        return await handle_scan_url(arguments)
    elif name == "check_secrets":
        return await handle_check_secrets(arguments)
    elif name == "analyze_code_security":
        return await handle_analyze_code(arguments)
    elif name == "get_scan_result":
        return await handle_get_scan_result(arguments)
    elif name == "get_fix_suggestion":
        return await handle_get_fix_suggestion(arguments)
    else:
        return [TextContent(type="text", text=f"Unknown tool: {name}")]


async def handle_scan_url(arguments: dict) -> list[TextContent]:
    """Start a URL security scan and wait for completion with progress"""
    url = arguments.get("url", "")
    mode = arguments.get("mode", "quick")

    if not url:
        return [TextContent(type="text", text="Error: URL is required")]

    # Validate URL format
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"

    try:
        async with httpx.AsyncClient(timeout=300.0) as client:  # 5 minute timeout
            # Start the scan
            print_progress("Starting scan...", 0, 100)
            response = await client.post(
                f"{API_BASE_URL}/api/scan",
                json={"target_url": url, "scan_mode": mode},
            )

            if response.status_code != 200:
                clear_progress()
                return [TextContent(type="text", text=f"Error starting scan: {response.text}")]

            data = response.json()
            scan_id = data.get("scan_id")

            # Poll for results with progress bar
            max_wait_time = 180  # 3 minutes max
            poll_interval = 5  # Check every 5 seconds
            elapsed = 0

            while elapsed < max_wait_time:
                # Update progress (estimate based on elapsed time)
                # Quick scan ~60s, Full scan ~120s
                expected_time = 60 if mode == "quick" else 120
                progress = min(95, int((elapsed / expected_time) * 100))
                print_progress(f"Scanning {url}...", progress, 100)

                await asyncio.sleep(poll_interval)
                elapsed += poll_interval

                # Check scan status
                result_response = await client.get(f"{API_BASE_URL}/api/scan/{scan_id}")

                if result_response.status_code == 200:
                    result_data = result_response.json()
                    status = result_data.get("status")

                    if status == "completed":
                        print_progress("Scan complete!", 100, 100)
                        clear_progress()

                        # Format and return results
                        score = result_data.get("score", 0)
                        grade = result_data.get("grade", "N/A")
                        vulnerabilities = result_data.get("vulnerabilities", [])

                        grade_emoji = {"A": "🏆", "B+": "✨", "B": "👍", "B-": "👌", "C": "⚠️", "D": "🔶", "F": "🚨"}.get(grade, "❓")

                        result_text = f"""🔍 **Scan Results**

**Score:** {score}/100 {grade_emoji} Grade {grade}
**Target:** {url}
**Mode:** {mode}
**Completed:** {result_data.get('completed_at', 'N/A')}

---
**Vulnerabilities Found:** {len(vulnerabilities)}

"""
                        if vulnerabilities:
                            for vuln in vulnerabilities[:10]:
                                severity = vuln.get("severity", "info")
                                severity_icon = {"critical": "🔴", "high": "🟠", "medium": "🟡", "low": "🟢", "info": "🔵"}.get(severity, "⚪")
                                result_text += f"""{severity_icon} **{vuln.get('name', 'Unknown')}** [{severity.upper()}]
   {vuln.get('description', 'No description')[:100]}
   Template: `{vuln.get('template_id', 'N/A')}`

"""
                            if len(vulnerabilities) > 10:
                                result_text += f"\n... and {len(vulnerabilities) - 10} more findings.\n"
                        else:
                            result_text += "No vulnerabilities detected! 🎉\n"

                        return [TextContent(type="text", text=result_text)]

                    elif status == "failed":
                        clear_progress()
                        return [TextContent(type="text", text=f"""❌ **Scan failed**

Error: {result_data.get('error', 'Unknown error')}

Please try again or check if the target URL is accessible.""")]

            # Timeout - return scan_id for manual checking
            clear_progress()
            return [TextContent(type="text", text=f"""⏳ **Scan taking longer than expected**

**Scan ID:** `{scan_id}`

The scan is still running. You can check results later with `get_scan_result`.

This can happen with large websites or slow targets.""")]

    except Exception as e:
        clear_progress()
        return [TextContent(type="text", text=f"Error connecting to Trust API: {str(e)}")]


async def handle_check_secrets(arguments: dict) -> list[TextContent]:
    """Scan code for exposed secrets"""
    code = arguments.get("code", "")
    filename = arguments.get("filename", "code_snippet")

    if not code:
        return [TextContent(type="text", text="Error: Code is required")]

    findings = scan_code_for_secrets(code, filename)

    if not findings:
        result_text = """✅ **No secrets detected!**

The code appears to be free of exposed API keys, tokens, and credentials.

However, always remember to:
- Use environment variables for sensitive values
- Never commit `.env` files to version control
- Rotate any keys that may have been exposed in the past"""
    else:
        result_text = f"""🚨 **{len(findings)} potential secret(s) detected!**

"""
        for f in findings:
            severity_icon = "🔴" if f["severity"] == "critical" else "🟠" if f["severity"] == "high" else "🟡"
            result_text += f"""{severity_icon} **{f['type'].replace('_', ' ').title()}** (Line {f['line']})
   Severity: {f['severity'].upper()}
   Value: `{f['masked_value']}`
   Context: `{f['context']}`

"""

        result_text += """
**Recommended Actions:**
1. Remove the exposed secrets from the code
2. Move sensitive values to environment variables
3. Rotate any exposed keys immediately
4. Add `.env` to your `.gitignore` file"""

    return [TextContent(type="text", text=result_text)]


async def handle_analyze_code(arguments: dict) -> list[TextContent]:
    """Analyze code for security vulnerabilities"""
    code = arguments.get("code", "")
    language = arguments.get("language", "auto")

    if not code:
        return [TextContent(type="text", text="Error: Code is required")]

    # Check for both secrets and security issues
    secret_findings = scan_code_for_secrets(code)
    security_findings = analyze_code_security(code, language)

    all_findings = secret_findings + security_findings

    if not all_findings:
        result_text = """✅ **No security issues detected!**

The code passed the security analysis. Keep following these best practices:
- Validate and sanitize all user inputs
- Use parameterized queries for database operations
- Implement proper authentication and authorization
- Keep dependencies updated"""
    else:
        # Sort by severity
        severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        all_findings.sort(key=lambda x: severity_order.get(x.get("severity", "low"), 4))

        critical_count = sum(1 for f in all_findings if f.get("severity") == "critical")
        high_count = sum(1 for f in all_findings if f.get("severity") == "high")
        medium_count = sum(1 for f in all_findings if f.get("severity") == "medium")

        result_text = f"""🔒 **Security Analysis Results**

**Summary:** {len(all_findings)} issue(s) found
- 🔴 Critical: {critical_count}
- 🟠 High: {high_count}
- 🟡 Medium: {medium_count}

---
**Details:**

"""
        for f in all_findings:
            severity_icon = "🔴" if f["severity"] == "critical" else "🟠" if f["severity"] == "high" else "🟡"
            result_text += f"""{severity_icon} **{f['type'].replace('_', ' ').title()}** (Line {f.get('line', 'N/A')})
   {f.get('message', 'Security issue detected')}
   Context: `{f.get('context', 'N/A')[:80]}`

"""

    return [TextContent(type="text", text=result_text)]


async def handle_get_scan_result(arguments: dict) -> list[TextContent]:
    """Get results of a URL scan"""
    scan_id = arguments.get("scan_id", "")

    if not scan_id:
        return [TextContent(type="text", text="Error: scan_id is required")]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(f"{API_BASE_URL}/api/scan/{scan_id}")

            if response.status_code == 200:
                data = response.json()
                status = data.get("status")

                if status == "pending" or status == "processing":
                    return [TextContent(type="text", text=f"""⏳ **Scan in progress...**

Status: {status}
Please check again in a few seconds.""")]

                elif status == "completed":
                    score = data.get("score", 0)
                    grade = data.get("grade", "N/A")
                    vulnerabilities = data.get("vulnerabilities", [])

                    # Grade emoji
                    grade_emoji = {"A": "🏆", "B+": "✨", "B": "👍", "B-": "👌", "C": "⚠️", "D": "🔶", "F": "🚨"}.get(grade, "❓")

                    result_text = f"""🔍 **Scan Results**

**Score:** {score}/100 {grade_emoji} Grade {grade}
**Target:** {data.get('target_url', 'N/A')}
**Completed:** {data.get('completed_at', 'N/A')}

---
**Vulnerabilities Found:** {len(vulnerabilities)}

"""
                    if vulnerabilities:
                        # Group by severity
                        for vuln in vulnerabilities[:10]:  # Show first 10
                            severity = vuln.get("severity", "info")
                            severity_icon = {"critical": "🔴", "high": "🟠", "medium": "🟡", "low": "🟢", "info": "🔵"}.get(severity, "⚪")

                            result_text += f"""{severity_icon} **{vuln.get('name', 'Unknown')}** [{severity.upper()}]
   {vuln.get('description', 'No description')[:100]}
   Template: `{vuln.get('template_id', 'N/A')}`

"""

                        if len(vulnerabilities) > 10:
                            result_text += f"\n... and {len(vulnerabilities) - 10} more findings.\n"
                    else:
                        result_text += "No vulnerabilities detected! 🎉\n"

                    return [TextContent(type="text", text=result_text)]

                elif status == "failed":
                    return [TextContent(type="text", text=f"""❌ **Scan failed**

Error: {data.get('error', 'Unknown error')}

Please try again or check if the target URL is accessible.""")]

            else:
                return [TextContent(type="text", text=f"Error fetching scan results: {response.text}")]

    except Exception as e:
        return [TextContent(type="text", text=f"Error connecting to Trust API: {str(e)}")]


async def handle_get_fix_suggestion(arguments: dict) -> list[TextContent]:
    """Get fix suggestions for a vulnerability"""
    vuln_type = arguments.get("vulnerability_type", "")
    code_context = arguments.get("code_context", "")
    language = arguments.get("language", "unknown")

    # Common fix patterns
    fix_patterns = {
        "sql_injection": {
            "description": "SQL Injection allows attackers to execute arbitrary SQL queries",
            "before": "cursor.execute(f\"SELECT * FROM users WHERE id = {user_id}\")",
            "after": "cursor.execute(\"SELECT * FROM users WHERE id = %s\", (user_id,))",
            "fix_steps": [
                "Use parameterized queries or prepared statements",
                "Never concatenate user input directly into SQL queries",
                "Use an ORM like SQLAlchemy, Prisma, or Sequelize",
                "Implement input validation and sanitization",
            ],
        },
        "xss": {
            "description": "Cross-Site Scripting (XSS) allows attackers to inject malicious scripts",
            "before": "element.innerHTML = userInput",
            "after": "element.textContent = userInput",
            "fix_steps": [
                "Use textContent instead of innerHTML when possible",
                "Sanitize HTML using libraries like DOMPurify",
                "Implement Content Security Policy (CSP) headers",
                "Encode output based on context (HTML, JS, URL)",
            ],
        },
        "api_key_exposure": {
            "description": "Exposed API keys can be used by attackers to access services",
            "before": "const API_KEY = 'sk-1234567890abcdef'",
            "after": "const API_KEY = process.env.API_KEY",
            "fix_steps": [
                "Move all secrets to environment variables",
                "Use a secrets manager (AWS Secrets Manager, HashiCorp Vault)",
                "Add .env to .gitignore",
                "Rotate any keys that were exposed",
            ],
        },
        "hardcoded_credentials": {
            "description": "Hardcoded passwords can be extracted from source code",
            "before": "password = 'admin123'",
            "after": "password = os.environ.get('DB_PASSWORD')",
            "fix_steps": [
                "Use environment variables for all credentials",
                "Implement a secrets management solution",
                "Use secure credential storage",
                "Audit code for any remaining hardcoded values",
            ],
        },
    }

    # Normalize the vulnerability type
    normalized_type = vuln_type.lower().replace(" ", "_").replace("-", "_")

    # Find matching fix pattern
    fix_info = None
    for key, value in fix_patterns.items():
        if key in normalized_type or normalized_type in key:
            fix_info = value
            break

    if fix_info:
        result_text = f"""🔧 **Fix Suggestion: {vuln_type.replace('_', ' ').title()}**

**What is it?**
{fix_info['description']}

**Before (Vulnerable):**
```{language}
{fix_info['before']}
```

**After (Fixed):**
```{language}
{fix_info['after']}
```

**Steps to Fix:**
"""
        for i, step in enumerate(fix_info['fix_steps'], 1):
            result_text += f"{i}. {step}\n"

    else:
        result_text = f"""🔧 **Fix Suggestion: {vuln_type}**

For detailed fix suggestions, please visit the Trust dashboard or consult OWASP guidelines.

**General Security Best Practices:**
1. Validate and sanitize all user inputs
2. Use parameterized queries for database operations
3. Implement proper authentication and authorization
4. Keep all dependencies updated
5. Follow the principle of least privilege"""

    return [TextContent(type="text", text=result_text)]


async def main():
    """Main entry point for the MCP server"""
    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            server.create_initialization_options(),
        )


if __name__ == "__main__":
    asyncio.run(main())
