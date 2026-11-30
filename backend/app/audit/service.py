"""Audit logging service."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit.models import AuditLog
from app.core.request_id import get_request_id


async def log_action(
    db: AsyncSession,
    actor_id: uuid.UUID | None,
    action: str,
    resource_type: str | None = None,
    resource_id: str | None = None,
    metadata: dict | None = None,
    ip_hash: str | None = None,
) -> AuditLog:
    """Record an audit log entry."""
    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        metadata_=metadata,
        ip_hash=ip_hash,
        request_id=get_request_id() or None,
    )
    db.add(entry)
    await db.flush()
    return entry


async def get_audit_logs(
    db: AsyncSession,
    page: int = 1,
    page_size: int = 50,
    action_filter: str | None = None,
    actor_filter: uuid.UUID | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> tuple[list[AuditLog], int]:
    """Get paginated audit logs with optional filters."""
    query = select(AuditLog)
    count_query = select(func.count(AuditLog.id))

    if action_filter:
        query = query.where(AuditLog.action == action_filter)
        count_query = count_query.where(AuditLog.action == action_filter)
    if actor_filter:
        query = query.where(AuditLog.actor_id == actor_filter)
        count_query = count_query.where(AuditLog.actor_id == actor_filter)
    if start_date:
        query = query.where(AuditLog.created_at >= start_date)
        count_query = count_query.where(AuditLog.created_at >= start_date)
    if end_date:
        query = query.where(AuditLog.created_at <= end_date)
        count_query = count_query.where(AuditLog.created_at <= end_date)

    total = (await db.execute(count_query)).scalar() or 0
    logs = (
        await db.execute(
            query.order_by(AuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()

    return list(logs), total
