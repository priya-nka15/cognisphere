"""Background jobs service: job creation, execution locks, and retry management."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.jobs.models import BackgroundJob, JobStatus


class JobResponse(BaseModel):
    id: uuid.UUID
    job_type: str
    status: str
    attempts: int
    max_attempts: int
    last_error: str | None = None
    scheduled_at: datetime
    completed_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


async def enqueue_job(
    db: AsyncSession,
    job_type: str,
    payload: dict | None = None,
    idempotency_key: str | None = None,
) -> JobResponse:
    """Enqueue a background task with optional idempotency key."""
    if idempotency_key:
        existing = (
            await db.execute(
                select(BackgroundJob).where(BackgroundJob.idempotency_key == idempotency_key)
            )
        ).scalar_one_or_none()
        if existing:
            return JobResponse.model_validate(existing)

    job = BackgroundJob(
        job_type=job_type,
        payload=payload,
        idempotency_key=idempotency_key,
        status=JobStatus.PENDING,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return JobResponse.model_validate(job)


async def list_jobs(db: AsyncSession, limit: int = 50) -> list[JobResponse]:
    stmt = select(BackgroundJob).order_by(BackgroundJob.created_at.desc()).limit(limit)
    records = (await db.execute(stmt)).scalars().all()
    return [JobResponse.model_validate(r) for r in records]


async def retry_job(db: AsyncSession, job_id: uuid.UUID) -> JobResponse:
    job = (await db.execute(select(BackgroundJob).where(BackgroundJob.id == job_id))).scalar_one_or_none()
    if not job:
        raise NotFoundError("Job not found")

    job.status = JobStatus.PENDING
    job.attempts = 0
    job.last_error = None
    job.locked_at = None
    await db.commit()
    return JobResponse.model_validate(job)
