"""Notifications service: drafting, human approval workflow, and retrieval."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundError
from app.notifications.models import Notification, NotificationStatus


class NotificationResponse(BaseModel):
    id: uuid.UUID
    recipient_id: uuid.UUID
    recipient_name: str | None = None
    recipient_email: str | None = None
    notification_type: str
    subject: str
    body: str
    status: str
    created_at: datetime
    approved_at: datetime | None = None
    sent_at: datetime | None = None

    model_config = {"from_attributes": True}


async def create_draft(
    db: AsyncSession,
    recipient_id: uuid.UUID,
    subject: str,
    body: str,
    notification_type: str = "overdue_reminder",
    created_by_id: uuid.UUID | None = None,
) -> NotificationResponse:
    notif = Notification(
        recipient_id=recipient_id,
        notification_type=notification_type,
        subject=subject,
        body=body,
        status=NotificationStatus.PENDING_APPROVAL,
        created_by_id=created_by_id,
    )
    db.add(notif)
    await db.commit()
    await db.refresh(notif)
    return NotificationResponse.model_validate(notif)


async def approve_notification(
    db: AsyncSession, notification_id: uuid.UUID, librarian_id: uuid.UUID
) -> NotificationResponse:
    """Approve and dispatch notification to recipient (Human-in-the-loop gate)."""
    notif = (
        await db.execute(select(Notification).where(Notification.id == notification_id))
    ).scalar_one_or_none()
    if not notif:
        raise NotFoundError("Notification not found")

    now = datetime.now(timezone.utc)
    notif.status = NotificationStatus.SENT
    notif.approved_by_id = librarian_id
    notif.approved_at = now
    notif.sent_at = now
    await db.commit()
    return NotificationResponse.model_validate(notif)


async def cancel_notification(db: AsyncSession, notification_id: uuid.UUID) -> None:
    notif = (
        await db.execute(select(Notification).where(Notification.id == notification_id))
    ).scalar_one_or_none()
    if not notif:
        raise NotFoundError("Notification not found")
    notif.status = NotificationStatus.CANCELLED
    await db.commit()


async def list_pending_approvals(db: AsyncSession) -> list[NotificationResponse]:
    """Retrieve notifications awaiting librarian approval."""
    stmt = (
        select(Notification)
        .options(selectinload(Notification.recipient))
        .where(Notification.status == NotificationStatus.PENDING_APPROVAL)
        .order_by(Notification.created_at.desc())
    )
    records = (await db.execute(stmt)).scalars().all()
    out = []
    for r in records:
        item = NotificationResponse.model_validate(r)
        if r.recipient:
            item.recipient_name = r.recipient.full_name
            item.recipient_email = r.recipient.email
        out.append(item)
    return out


async def list_user_notifications(db: AsyncSession, user_id: uuid.UUID) -> list[NotificationResponse]:
    """Retrieve dispatched notifications received by user."""
    stmt = (
        select(Notification)
        .where(Notification.recipient_id == user_id, Notification.status == NotificationStatus.SENT)
        .order_by(Notification.created_at.desc())
    )
    records = (await db.execute(stmt)).scalars().all()
    return [NotificationResponse.model_validate(r) for r in records]
