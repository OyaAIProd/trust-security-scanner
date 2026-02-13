"""Simple in-memory rate limiter middleware for FastAPI."""

import time
from collections import defaultdict
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

# Per-path rate limit config: (max_requests, window_seconds)
RATE_LIMITS = {
    "POST /api/scan": (5, 60),
    "POST /api/analyze": (10, 60),
}
DEFAULT_LIMIT = (60, 60)  # 60 requests per 60 seconds


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app):
        super().__init__(app)
        # {client_ip: {route_key: [(timestamp, ...)]}}
        self._requests: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))

    def _get_client_ip(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return request.client.host if request.client else "unknown"

    async def dispatch(self, request: Request, call_next):
        client_ip = self._get_client_ip(request)
        route_key = f"{request.method} {request.url.path}"

        max_requests, window = RATE_LIMITS.get(route_key, DEFAULT_LIMIT)
        now = time.time()

        # Clean old entries
        timestamps = self._requests[client_ip][route_key]
        self._requests[client_ip][route_key] = [t for t in timestamps if now - t < window]

        if len(self._requests[client_ip][route_key]) >= max_requests:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests"},
                headers={"Retry-After": str(window)},
            )

        self._requests[client_ip][route_key].append(now)
        return await call_next(request)
