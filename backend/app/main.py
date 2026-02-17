"""
Trust Backend - FastAPI Application
AI-powered security vulnerability scanner
"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import get_settings
from app.limiter import RateLimitMiddleware
from app.api.routes import scan, analyze, badge, repo_scan

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan - startup and shutdown"""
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

    # Cleanup expired AI cache entries on startup
    try:
        from app.services.supabase_client import get_supabase_service
        supabase = get_supabase_service()
        deleted = await supabase.cleanup_expired_cache(days=30)
        if deleted > 0:
            print(f"Cleaned up {deleted} expired AI cache entries")
    except Exception as e:
        print(f"AI cache cleanup failed (non-critical): {e}")

    # Recover stuck scans (left in "processing" state from previous crash)
    try:
        from app.models.schemas import ScanStatus
        stuck_scans = await supabase.get_scans_by_status("processing")
        for stuck in stuck_scans:
            await supabase.update_scan_status(
                stuck["id"],
                ScanStatus.FAILED,
                error_message="Server restarted during scan",
            )
        if stuck_scans:
            print(f"Recovered {len(stuck_scans)} stuck scans")
    except Exception as e:
        print(f"Stuck scan recovery failed (non-critical): {e}")

    # Start background scheduler for scheduled scans
    scheduler_task = None
    try:
        from app.services.scheduler import scheduler_loop
        scheduler_task = asyncio.create_task(scheduler_loop())
        print("Background scheduler started")
    except Exception as e:
        print(f"Scheduler startup failed (non-critical): {e}")

    yield

    # Shutdown
    if scheduler_task:
        scheduler_task.cancel()
        try:
            await scheduler_task
        except asyncio.CancelledError:
            pass
    print("Trust API shutting down...")


app = FastAPI(
    title="Trust API",
    description="AI-powered security vulnerability scanner for web applications",
    version="1.0.0",
    lifespan=lifespan,
)

# Rate limiting middleware
app.add_middleware(RateLimitMiddleware)

# CORS middleware
_settings = get_settings()
_default_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "https://trust-security.vercel.app",
]

if _settings.environment == "production":
    # Production: use explicit allowed origins only (no wildcard regex)
    _cors_origins = _settings.allowed_origins if _settings.allowed_origins else _default_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
else:
    # Development: allow localhost + all vercel.app subdomains
    _cors_origins = _default_origins + _settings.allowed_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins,
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# Include routers
app.include_router(scan.router)
app.include_router(analyze.router)
app.include_router(badge.router)
app.include_router(repo_scan.router)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "detail": "An unexpected error occurred"},
    )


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


@app.post("/api/cron/run-schedules")
async def cron_run_schedules(request: Request):
    """
    Trigger scheduled scan check. Can be called by Cloud Scheduler.
    Protected by admin secret in production.
    """
    settings = get_settings()

    if settings.environment == "production":
        admin_secret = request.headers.get("X-Admin-Secret", "")
        if not settings.admin_secret or admin_secret != settings.admin_secret:
            raise HTTPException(status_code=403, detail="Forbidden")

    from app.services.scheduler import check_and_run_due_scans
    triggered = await check_and_run_due_scans()
    return {"status": "ok", "triggered": triggered}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
