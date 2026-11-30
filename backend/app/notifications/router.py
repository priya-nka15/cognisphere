"""Notifications API router."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit.service import log_action
from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.core.database import get_db
from app.notifications import service as notif_service
from app.notifications.service import NotificationResponse

router = APIRouter(prefix="/api/v1/notifications", tags=["notifications"])


class NotificationCreateRequest(BaseModel):
    recipient_id: uuid.UUID
    subject: str
    body: str
    notification_type: str = "overdue_reminder"


@router.post("", response_model=NotificationResponse, status_code=status.HTTP_201_CREATED)
async def create_notification_draft(
    payload: NotificationCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Create draft notification queued for staff review."""
    return await notif_service.create_draft(
        db=db,
        recipient_id=payload.recipient_id,
        subject=payload.subject,
        body=payload.body,
        notification_type=payload.notification_type,
        created_by_id=current_user.id,
    )


@router.get("/pending", response_model=list[NotificationResponse])
async def list_pending_approvals(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("librarian", "admin")),
):
    """View draft notifications awaiting staff authorization."""
    return await notif_service.list_pending_approvals(db=db)


@router.post("/{notification_id}/approve", response_model=NotificationResponse)
async def approve_notification_endpoint(
    notification_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Explicitly approve and dispatch draft notification (Human-in-the-loop)."""
    notif = await notif_service.approve_notification(
        db=db, notification_id=notification_id, librarian_id=current_user.id
    )
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="notification.approve",
        resource_type="notification",
        resource_id=str(notification_id),
    )
    return notif


@router.post("/{notification_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_notification_endpoint(
    notification_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Cancel a draft notification."""
    await notif_service.cancel_notification(db=db, notification_id=notification_id)


@router.get("/my", response_model=list[NotificationResponse])
async def get_my_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get dispatched notifications for current logged-in user."""
    return await notif_service.list_user_notifications(db=db, user_id=current_user.id)
