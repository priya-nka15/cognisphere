"""Analytics API router."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics import service as analytics_service
from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.core.database import get_db

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


@router.get("/dashboard", response_model=analytics_service.DashboardStats)
async def get_dashboard_stats_endpoint(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Get high-level library operational overview counters."""
    return await analytics_service.get_dashboard_metrics(db=db)


@router.get("/subjects", response_model=list[analytics_service.SubjectBorrowingCount])
async def get_popular_subjects_endpoint(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Get borrowing volume by academic subject category."""
    return await analytics_service.get_popular_subjects(db=db)
