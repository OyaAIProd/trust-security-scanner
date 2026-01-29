"""
Trust Backend - FastAPI Application
AI-powered security vulnerability scanner
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.api.routes import scan, analyze, badge, mcp


# Get MCP app and server for lifespan integration
mcp_app = mcp.get_mcp_app()
mcp_server = mcp.get_mcp_server()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Combined lifespan for FastAPI app and MCP server"""
    import subprocess
    import os

    # Startup
    settings = get_settings()
    errors = settings.validate()

    if errors:
        print("Configuration warnings:")
        for error in errors:
            print(f"  - {error}")

    print("Trust API starting...")
    print(f"Environment: {settings.environment}")

    # Check Nuclei installation
    try:
        result = subprocess.run(["nuclei", "-version"], capture_output=True, text=True, timeout=10)
        print(f"Nuclei version: {result.stdout.strip()}")
        if result.stderr:
            print(f"Nuclei stderr: {result.stderr.strip()}")
    except Exception as e:
        print(f"Nuclei check failed: {e}")

    # Check templates directory
    templates_paths = [
        "/root/nuclei-templates",
        os.path.expanduser("~/nuclei-templates"),
        "/root/.nuclei-templates",
    ]
    for path in templates_paths:
        if os.path.exists(path):
            # Count actual yaml files
            import glob
            yaml_files = glob.glob(f"{path}/**/*.yaml", recursive=True)
            print(f"Templates at {path}: {len(yaml_files)} yaml files")
            # List first level directories
            dirs = [d for d in os.listdir(path) if os.path.isdir(os.path.join(path, d))]
            print(f"Template categories: {dirs[:10]}")
            break
    else:
        print("WARNING: No nuclei templates directory found!")

    # Run MCP session manager within the lifespan context
    async with mcp_server.session_manager.run():
        yield

    # Shutdown
    print("Trust API shutting down...")


app = FastAPI(
    title="Trust API",
    description="AI-powered security vulnerability scanner for web applications",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "https://*.vercel.app",
        "*",  # Allow all for development - restrict in production
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(scan.router)
app.include_router(analyze.router)
app.include_router(badge.router)
app.include_router(mcp.router)

# Mount MCP HTTP server at /mcp
app.mount("/mcp", mcp_app)


@app.get("/")
async def root():
    """Root endpoint - health check"""
    return {
        "service": "Trust API",
        "version": "1.0.0",
        "status": "healthy"
    }


@app.get("/health")
async def health_check():
    """Health check endpoint for Cloud Run"""
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
