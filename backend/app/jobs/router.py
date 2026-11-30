"""Background jobs API router (Admin only)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_role
from app.auth.models import User
from app.core.database import get_db
from app.jobs import service as job_service
from app.jobs.service import JobResponse

router = APIRouter(prefix="/api/v1/jobs", tags=["jobs"])


@router.get("", response_model=list[JobResponse])
async def list_background_jobs(
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_role("admin")),
):
    """View status, execution attempts, and errors of scheduled jobs (Admin only)."""
    return await job_service.list_jobs(db=db, limit=limit)


@router.post("/{job_id}/retry", response_model=JobResponse)
async def retry_failed_job(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_role("admin")),
):
    """Manually re-queue a failed background job."""
    return await job_service.retry_job(db=db, job_id=job_id)
