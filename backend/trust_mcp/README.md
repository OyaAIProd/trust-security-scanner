# Trust MCP Server

AI-powered security vulnerability scanner for Claude Code, Claude Desktop, Cursor, and other MCP-compatible tools.

## Features

- **URL Security Scanning**: Scan websites for vulnerabilities using Nuclei
- **Secret Detection**: Find exposed API keys, tokens, and credentials in code
- **Code Security Analysis**: Detect SQL injection, XSS, and other vulnerabilities
- **AI-Powered Fix Suggestions**: Get code fixes for detected issues

## Installation

### Using pip

```bash
pip install trust-mcp-server
```

### Using uvx (recommended)

```bash
uvx trust-mcp-server
```

## Configuration

### Claude Desktop

Add to your `claude_desktop_config.json`:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "trust-security": {
      "command": "uvx",
      "args": ["trust-mcp-server"]
    }
  }
}
```

### Claude Code

Add to your `.mcp.json`:

```json
{
  "mcpServers": {
    "trust-security": {
      "command": "uvx",
      "args": ["trust-mcp-server"]
    }
  }
}
```

### Cursor IDE

Go to Settings > MCP and add:

```json
{
  "trust-security": {
    "command": "uvx",
    "args": ["trust-mcp-server"]
  }
}
```

## Available Tools

### `scan_url`

Scan a website for security vulnerabilities.

```
scan_url(url="https://example.com", mode="quick")
```

**Parameters:**
- `url` (required): The URL to scan
- `mode` (optional): "quick", "full", or "critical"

### `check_secrets`

Scan code for exposed API keys, tokens, and credentials.

```
check_secrets(code="const API_KEY = 'sk-...'", filename="config.js")
```

**Parameters:**
- `code` (required): The code to scan
- `filename` (optional): Filename for context

**Detects:**
- AWS Access Keys and Secret Keys
- GitHub Tokens (Personal, Fine-grained, OAuth)
- OpenAI API Keys
- Anthropic API Keys
- Stripe Keys (Live and Test)
- Slack Tokens and Webhooks
- Discord Tokens and Webhooks
- Google API Keys
- Firebase Keys
- Twilio Credentials
- SendGrid and Mailgun Keys
- Supabase Keys
- JWT Tokens
- Private Keys
- Hardcoded Passwords

### `analyze_code_security`

Analyze code for common security vulnerabilities.

```
analyze_code_security(code="...", language="python")
```

**Parameters:**
- `code` (required): The code to analyze
- `language` (optional): "auto", "python", "javascript", "typescript", "go", "java"

**Detects:**
- SQL Injection
- Cross-Site Scripting (XSS)
- Hardcoded Credentials
- Insecure Random Number Generation
- Dangerous eval/exec Usage
- Shell Injection
- Path Traversal
- Weak Cryptography
- CORS Misconfiguration
- JWT None Algorithm

### `get_scan_result`

Get results of a previously started URL scan.

```
get_scan_result(scan_id="abc123")
```

### `get_fix_suggestion`

Get AI-powered fix suggestions for vulnerabilities.

```
get_fix_suggestion(
    vulnerability_type="sql_injection",
    code_context="cursor.execute(f'SELECT * FROM users WHERE id = {id}')",
    language="python"
)
```

## Usage Examples

### In Claude Desktop or Claude Code

Just ask naturally:

- "Scan https://my-app.com for security vulnerabilities"
- "Check this code for exposed API keys: [paste code]"
- "Is this code vulnerable to SQL injection?"
- "How do I fix this XSS vulnerability?"

### Example Conversation

```
You: Can you check this code for security issues?

const stripe = require('stripe')('sk_live_abc123...');
app.get('/users', (req, res) => {
  db.query(`SELECT * FROM users WHERE id = ${req.query.id}`);
});

Claude: I'll analyze this code for security vulnerabilities.

[Uses check_secrets and analyze_code_security tools]

🚨 2 critical issues found:

1. 🔴 Stripe Live Key Exposure (Line 1)
   - Your production Stripe key is hardcoded
   - Move to environment variable: process.env.STRIPE_SECRET_KEY

2. 🔴 SQL Injection (Line 3)
   - User input directly in SQL query
   - Use parameterized queries instead

Would you like me to show you the fixed code?
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `TRUST_API_URL` | Trust backend API URL | `https://trust-api-....run.app` |

## Development

```bash
# Clone the repository
git clone https://github.com/trust-security/trust-mcp-server.git
cd trust-mcp-server

# Install dependencies
pip install -e ".[dev]"

# Run tests
pytest

# Run the server directly
python -m trust_mcp_server
```

## License

MIT License - see [LICENSE](LICENSE) for details.

## Related

- [Trust Security Scanner](https://check-your-trust.com) - Web-based security scanner
- [MCP Protocol](https://modelcontextprotocol.io) - Model Context Protocol specification
- [Claude Code](https://claude.ai/claude-code) - Claude's CLI tool
