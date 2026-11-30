"""Analytics service providing aggregated operational statistics and borrowing trends."""

from __future__ import annotations

from datetime import datetime, timezone
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalogue.models import Book, BookCopy, CopyStatus
from app.circulation.models import BorrowRecord, BorrowStatus


class DashboardStats(BaseModel):
    total_titles: int
    total_copies: int
    available_copies: int
    active_loans: int
    overdue_loans: int
    return_rate_percentage: float


class SubjectBorrowingCount(BaseModel):
    subject: str
    borrow_count: int


async def get_dashboard_metrics(db: AsyncSession) -> DashboardStats:
    now = datetime.now(timezone.utc)

    total_titles = (await db.execute(select(func.count(Book.id)))).scalar() or 0
    total_copies = (await db.execute(select(func.count(BookCopy.id)))).scalar() or 0
    avail_copies = (
        await db.execute(select(func.count(BookCopy.id)).where(BookCopy.status == CopyStatus.AVAILABLE))
    ).scalar() or 0

    active_loans = (
        await db.execute(select(func.count(BorrowRecord.id)).where(BorrowRecord.status == BorrowStatus.ACTIVE))
    ).scalar() or 0

    overdue_loans = (
        await db.execute(
            select(func.count(BorrowRecord.id)).where(
                BorrowRecord.status == BorrowStatus.ACTIVE, BorrowRecord.due_date < now
            )
        )
    ).scalar() or 0

    total_borrowings = (await db.execute(select(func.count(BorrowRecord.id)))).scalar() or 0
    returned_borrowings = (
        await db.execute(select(func.count(BorrowRecord.id)).where(BorrowRecord.status == BorrowStatus.RETURNED))
    ).scalar() or 0

    return_rate = (
        round((returned_borrowings / total_borrowings) * 100, 1) if total_borrowings > 0 else 100.0
    )

    return DashboardStats(
        total_titles=total_titles,
        total_copies=total_copies,
        available_copies=avail_copies,
        active_loans=active_loans,
        overdue_loans=overdue_loans,
        return_rate_percentage=return_rate,
    )


async def get_popular_subjects(db: AsyncSession) -> list[SubjectBorrowingCount]:
    """Retrieve top subjects ranked by borrowing frequency."""
    stmt = (
        select(Book.subject, func.count(BorrowRecord.id).label("cnt"))
        .join(BookCopy, BookCopy.book_id == Book.id)
        .join(BorrowRecord, BorrowRecord.copy_id == BookCopy.id)
        .where(Book.subject.isnot(None))
        .group_by(Book.subject)
        .order_by(func.count(BorrowRecord.id).desc())
        .limit(6)
    )
    rows = (await db.execute(stmt)).all()
    return [SubjectBorrowingCount(subject=r[0], borrow_count=r[1]) for r in rows]
