"""Library Operations Agent: prepares overdue notices and operational reports (draft status)."""

from __future__ import annotations

import uuid

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.circulation import service as circ_service


class DraftReminder(BaseModel):
    user_id: uuid.UUID
    user_name: str
    user_email: str
    book_title: str
    copy_number: int
    days_overdue: int
    proposed_subject: str
    proposed_body: str
    status: str = "draft"  # Requires librarian approval


class OperationsSummary(BaseModel):
    total_overdue: int
    draft_reminders_prepared: list[DraftReminder]
    action_note: str


async def prepare_overdue_actions(db: AsyncSession) -> OperationsSummary:
    """Analyze overdue loans and prepare draft reminders for librarian approval.
    Enforces that actions are never auto-sent without explicit confirmation.
    """
    records, total = await circ_service.list_circulation(db=db, status_filter="overdue", page_size=50)

    drafts = []
    for r in records:
        draft = DraftReminder(
            user_id=r.user_id,
            user_name=r.user_name or "Library Member",
            user_email=r.user_email or "student@rnsit.ac.in",
            book_title=r.book_title or "Library Book",
            copy_number=r.copy_number or 1,
            days_overdue=3,
            proposed_subject=f"Overdue Notice: {r.book_title}",
            proposed_body=(
                f"Dear {r.user_name},\n\n"
                f"Our records indicate that '{r.book_title}' (Copy #{r.copy_number}) "
                f"was due on {r.due_date.strftime('%Y-%m-%d')}. "
                f"Please return or renew this copy at the RNSIT Circulation Desk promptly."
            ),
            status="draft",
        )
        drafts.append(draft)

    return OperationsSummary(
        total_overdue=total,
        draft_reminders_prepared=drafts,
        action_note="Draft notifications prepared. Review and approve before sending.",
    )
