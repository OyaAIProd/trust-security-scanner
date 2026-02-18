"""Trust Backend Auth Utilities
JWT verification via Supabase for optional/required authentication."""

import asyncio
from fastapi import Depends, HTTPException, Request
from app.logging_config import get_logger
from app.services.supabase_client import get_supabase_service

logger = get_logger(__name__)


async def get_current_user(request: Request) -> dict | None:
    """
    Authorization: Bearer {supabase_access_token} 헤더에서 사용자 정보 추출.
    토큰 없으면 None 반환 (선택적 인증 지원 — 비회원도 스캔 가능).
    """
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header.split(" ", 1)[1]
    if not token:
        return None
    try:
        supabase = get_supabase_service()
        user_response = await asyncio.to_thread(
            lambda: supabase.client.auth.get_user(token)
        )
        return user_response.user if user_response and user_response.user else None
    except Exception as e:
        logger.debug("auth_token_invalid", error=str(e))
        return None


async def require_auth(user=Depends(get_current_user)) -> dict:
    """인증 필수 엔드포인트용 의존성"""
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user
