"""Search events and search analytics endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.core.database import get_db
from app.search import service as search_service
from app.search.schemas import SearchAnalyticsResponse, SearchEventCreate, SearchEventResponse

router = APIRouter(prefix="/api/v1/search", tags=["search"])


@router.post("/events", response_model=SearchEventResponse, status_code=status.HTTP_201_CREATED)
async def log_search_event(
    payload: SearchEventCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Log an anonymized search query event for discovery analytics."""
    event = await search_service.record_search(
        db=db,
        query=payload.query,
        results_count=payload.results_count,
        filters=payload.filters,
        source=payload.source,
        user_role=current_user.role,
    )
    return SearchEventResponse.model_validate(event)


@router.get("/analytics", response_model=SearchAnalyticsResponse)
async def get_search_analytics(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("librarian", "admin")),
):
    """View aggregated search analytics & zero-result trends (Librarian/Admin only)."""
    return await search_service.get_search_analytics(db=db)
