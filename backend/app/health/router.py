"""Health check endpoint."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.database import health_check

router = APIRouter(prefix="/api/v1/health", tags=["health"])


@router.get("")
async def get_health():
    """Return application health status."""
    settings = get_settings()
    db_ok = await health_check()

    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "disconnected",
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
