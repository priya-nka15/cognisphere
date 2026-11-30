"""Library Operations Agent: prepares overdue notices and operational reports (draft status)."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.tool_registry import registry
from app.audit.models import AuditLog
from app.circulation import service as circ_service

OPERATIONS_TIMEOUT_SECONDS = 8.0


class DraftReminder(BaseModel):
    user_id: uuid.UUID
    user_name: str
    user_email: str
    book_title: str
    copy_number: int
    days_overdue: int
    proposed_subject: str
    proposed_body: str
    status: str = "draft"
    requires_approval: bool = True


class OperationsSummary(BaseModel):
    total_overdue: int
    draft_reminders_prepared: list[DraftReminder]
    action_note: str
    requires_approval: bool = True


@registry.register(
    name="prepare_overdue_report",
    description="Prepare a report of overdue borrow records for librarian review.",
    parameters={"type": "object", "properties": {}, "required": []},
    allowed_roles=["librarian", "admin"],
)
async def tool_prepare_overdue_report(db: AsyncSession) -> dict:
    records, total = await circ_service.list_circulation(
        db=db, status_filter="overdue", page_size=50
    )
    return {
        "total_overdue": total,
        "requires_approval": True,
        "records_count": len(records),
    }


@registry.register(
    name="prepare_circulation_summary",
    description="Prepare aggregated circulation summary statistics.",
    parameters={"type": "object", "properties": {}, "required": []},
    allowed_roles=["librarian", "admin"],
)
async def tool_prepare_circulation_summary(db: AsyncSession) -> dict:
    summary = await circ_service.get_circulation_summary(db=db)
    return {
        "active_borrows": summary.active_borrows,
        "overdue_borrows": summary.overdue_borrows,
        "requires_approval": True,
    }


@registry.register(
    name="draft_reminder_message",
    description="Draft a reminder message template for an overdue borrow record.",
    parameters={
        "type": "object",
        "properties": {
            "user_name": {"type": "string"},
            "book_title": {"type": "string"},
            "copy_number": {"type": "integer"},
            "due_date": {"type": "string"},
        },
        "required": ["user_name", "book_title"],
    },
    allowed_roles=["librarian", "admin"],
)
def tool_draft_reminder_message(
    user_name: str, book_title: str, copy_number: int = 1, due_date: str = "recently"
) -> dict:
    return {
        "subject": f"Overdue Notice: {book_title}",
        "body": (
            f"Dear {user_name},\n\n"
            f"Our records indicate that '{book_title}' (Copy #{copy_number}) "
            f"was due on {due_date}. "
            f"Please return or renew this copy at the RNSIT Circulation Desk promptly."
        ),
        "status": "draft",
        "requires_approval": True,
    }


async def _prepare_overdue_impl(
    db: AsyncSession, actor_id: uuid.UUID | None = None
) -> OperationsSummary:
    records, total = await circ_service.list_circulation(
        db=db, status_filter="overdue", page_size=50
    )

    now = datetime.now(UTC)
    drafts: list[DraftReminder] = []
    for r in records:
        days_overdue = max(1, (now - r.due_date).days) if r.due_date else 1
        tmpl = tool_draft_reminder_message(
            user_name=r.user_name or "Library Member",
            book_title=r.book_title or "Library Book",
            copy_number=r.copy_number or 1,
            due_date=r.due_date.strftime("%Y-%m-%d") if r.due_date else "recently",
        )
        drafts.append(
            DraftReminder(
                user_id=r.user_id,
                user_name=r.user_name or "Library Member",
                user_email=r.user_email or "student@rnsit.ac.in",
                book_title=r.book_title or "Library Book",
                copy_number=r.copy_number or 1,
                days_overdue=days_overdue,
                proposed_subject=tmpl["subject"],
                proposed_body=tmpl["body"],
                status="draft",
                requires_approval=True,
            )
        )

    db.add(
        AuditLog(
            actor_id=actor_id,
            action="agent_tool_invocation",
            resource_type="operations_agent",
            metadata_={
                "tool": "prepare_overdue_report",
                "total_overdue": total,
                "drafts_prepared": len(drafts),
                "requires_approval": True,
            },
        )
    )
    await db.commit()

    return OperationsSummary(
        total_overdue=total,
        draft_reminders_prepared=drafts,
        action_note="Draft notifications prepared. Review and approve before sending.",
        requires_approval=True,
    )


async def prepare_overdue_actions(
    db: AsyncSession, actor_id: uuid.UUID | None = None
) -> OperationsSummary:
    """Analyze overdue loans and prepare draft reminders for librarian approval."""
    try:
        return await asyncio.wait_for(
            _prepare_overdue_impl(db=db, actor_id=actor_id),
            timeout=OPERATIONS_TIMEOUT_SECONDS,
        )
    except TimeoutError:
        return OperationsSummary(
            total_overdue=0,
            draft_reminders_prepared=[],
            action_note="Operations agent timed out while preparing overdue report.",
            requires_approval=True,
        )
