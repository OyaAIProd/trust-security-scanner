"""Trust MCP Server - Security Scanner for AI Assistants"""

__version__ = "0.1.0"

def main():
    """Entry point for the MCP server"""
    import asyncio
    from .server import main as _main
    asyncio.run(_main())
