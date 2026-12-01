"""Circulation service layer with transactional locking for issue, return, and renewal."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth.models import User
from app.catalogue.models import Book, BookCopy, CopyStatus
from app.circulation.models import BorrowRecord, BorrowStatus
from app.circulation.schemas import BorrowRecordResponse, CirculationSummary
from app.core.exceptions import ConflictError, NotFoundError, ValidationError

MAX_RENEWALS = 2
MAX_ACTIVE_LOANS_STUDENT = 3


def _ensure_utc(dt: datetime) -> datetime:
    """Ensure a datetime is timezone-aware UTC."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _record_to_response(rec: BorrowRecord) -> BorrowRecordResponse:
    now = datetime.now(timezone.utc)
    is_overdue = rec.status == BorrowStatus.ACTIVE and _ensure_utc(rec.due_date) < now
    book_title = rec.copy.book.title if rec.copy and rec.copy.book else None
    book_id = rec.copy.book.id if rec.copy and rec.copy.book else None
    copy_number = rec.copy.copy_number if rec.copy else None
    user_name = rec.user.name if rec.user else None
    user_usn = rec.user.usn if rec.user else None
    user_email = rec.user.email if rec.user else None

    return BorrowRecordResponse(
        id=rec.id,
        user_id=rec.user_id,
        user_name=user_name,
        user_usn=user_usn,
        user_email=user_email,
        copy_id=rec.copy_id,
        book_id=book_id,
        book_title=book_title,
        copy_number=copy_number,
        borrow_date=rec.borrow_date,
        due_date=rec.due_date,
        return_date=rec.return_date,
        renewal_count=rec.renewal_count,
        status=BorrowStatus.OVERDUE.value if is_overdue else rec.status.value,
        is_overdue=is_overdue,
        created_at=rec.created_at,
    )


async def issue_book(
    db: AsyncSession,
    copy_id: uuid.UUID,
    user_id: uuid.UUID | None = None,
    usn: str | None = None,
    duration_days: int = 14,
    issued_by_id: uuid.UUID | None = None,
) -> BorrowRecordResponse:
    """Issue a book copy to a user (by USN or user_id) with row-level locking."""
    # 1. Verify user exists by USN or user_id
    user = None
    if usn and usn.strip():
        normalized_usn = usn.strip().upper()
        user = (
            await db.execute(select(User).where(func.upper(User.usn) == normalized_usn))
        ).scalar_one_or_none()
        if not user:
            raise NotFoundError(f"No student found with USN '{normalized_usn}'")
    elif user_id:
        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if not user:
            raise NotFoundError("User not found")
    else:
        raise ValidationError("Either student USN or user_id must be provided")

    if not user.is_active:
        raise ValidationError("User account is inactive")

    active_count = (
        await db.execute(
            select(func.count(BorrowRecord.id)).where(
                and_(BorrowRecord.user_id == user.id, BorrowRecord.status == BorrowStatus.ACTIVE)
            )
        )
    ).scalar() or 0

    if user.role.value == "student" and active_count >= MAX_ACTIVE_LOANS_STUDENT:
        raise ConflictError(
            f"Student has reached the maximum borrowing limit of {MAX_ACTIVE_LOANS_STUDENT} active books."
        )

    # 2. Lock the copy row to prevent concurrent race condition issues
    copy_stmt = (
        select(BookCopy)
        .options(selectinload(BookCopy.book))
        .where(BookCopy.id == copy_id)
        .with_for_update()
    )
    copy = (await db.execute(copy_stmt)).scalar_one_or_none()
    if not copy:
        raise NotFoundError("Book copy not found")

    if copy.status != CopyStatus.AVAILABLE:
        raise ConflictError(f"Book copy is currently {copy.status.value} and cannot be issued.")

    # 3. Create borrowing record & update copy status
    now = datetime.now(timezone.utc)
    due_date = now + timedelta(days=duration_days)

    record = BorrowRecord(
        user_id=user.id,
        copy_id=copy_id,
        issued_by_id=issued_by_id,
        borrow_date=now,
        due_date=due_date,
        renewal_count=0,
        status=BorrowStatus.ACTIVE,
    )
    copy.status = CopyStatus.BORROWED

    db.add(record)
    await db.commit()

    # Re-fetch with relationships loaded
    full_rec = (
        await db.execute(
            select(BorrowRecord)
            .options(
                selectinload(BorrowRecord.user),
                selectinload(BorrowRecord.copy).selectinload(BookCopy.book),
            )
            .where(BorrowRecord.id == record.id)
        )
    ).scalar_one()

    return _record_to_response(full_rec)


async def return_book(db: AsyncSession, copy_id: uuid.UUID) -> BorrowRecordResponse:
    """Return a currently issued book copy."""
    # Lock copy row
    copy = (
        await db.execute(
            select(BookCopy).where(BookCopy.id == copy_id).with_for_update()
        )
    ).scalar_one_or_none()
    if not copy:
        raise NotFoundError("Book copy not found")

    # Find active borrow record
    record = (
        await db.execute(
            select(BorrowRecord)
            .options(
                selectinload(BorrowRecord.user),
                selectinload(BorrowRecord.copy).selectinload(BookCopy.book),
            )
            .where(
                and_(BorrowRecord.copy_id == copy_id, BorrowRecord.status == BorrowStatus.ACTIVE)
            )
            .with_for_update()
        )
    ).scalar_one_or_none()

    if not record:
        raise NotFoundError("No active borrowing record found for this copy")

    now = datetime.now(timezone.utc)
    record.status = BorrowStatus.RETURNED
    record.return_date = now
    copy.status = CopyStatus.AVAILABLE

    await db.commit()
    return _record_to_response(record)


async def validate_renewable_record(
    db: AsyncSession,
    record_id: uuid.UUID,
    user_id: uuid.UUID | None = None,
    reject_overdue: bool = False,
) -> tuple[str, list[str]]:
    """Verify a borrow record is eligible for renewal and return (book_title, author_names)."""
    record = (
        await db.execute(
            select(BorrowRecord)
            .options(
                selectinload(BorrowRecord.copy)
                .selectinload(BookCopy.book)
                .selectinload(Book.authors)
            )
            .where(BorrowRecord.id == record_id)
        )
    ).scalar_one_or_none()

    if not record:
        raise NotFoundError("Borrow record not found")

    if user_id and record.user_id != user_id:
        raise ValidationError("You are not authorized to renew this record")

    if record.status != BorrowStatus.ACTIVE:
        raise ConflictError("Only active borrowings can be renewed")

    now = datetime.now(timezone.utc)
    if reject_overdue and _ensure_utc(record.due_date) < now:
        raise ConflictError(
            "Overdue books cannot be renewed online. Please return the book directly to the library."
        )

    if record.renewal_count >= MAX_RENEWALS:
        raise ConflictError(f"Maximum renewal limit of {MAX_RENEWALS} times reached")

    book = record.copy.book if record.copy else None
    book_title = book.title if book else ""
    author_names = [a.name for a in book.authors] if book and book.authors else []
    return book_title, author_names


async def renew_book(
    db: AsyncSession,
    record_id: uuid.UUID,
    duration_days: int = 14,
    user_id: uuid.UUID | None = None,
    reject_overdue: bool = False,
) -> BorrowRecordResponse:
    """Renew an active borrowing record."""
    record = (
        await db.execute(
            select(BorrowRecord)
            .options(
                selectinload(BorrowRecord.user),
                selectinload(BorrowRecord.copy).selectinload(BookCopy.book),
            )
            .where(BorrowRecord.id == record_id)
            .with_for_update()
        )
    ).scalar_one_or_none()

    if not record:
        raise NotFoundError("Borrow record not found")

    if user_id and record.user_id != user_id:
        raise ValidationError("You are not authorized to renew this record")

    if record.status != BorrowStatus.ACTIVE:
        raise ConflictError("Only active borrowings can be renewed")

    now = datetime.now(timezone.utc)
    due_date_utc = _ensure_utc(record.due_date)
    if reject_overdue and due_date_utc < now:
        raise ConflictError(
            "Overdue books cannot be renewed online. Please return the book directly to the library."
        )

    if record.renewal_count >= MAX_RENEWALS:
        raise ConflictError(f"Maximum renewal limit of {MAX_RENEWALS} times reached")

    base_date = max(due_date_utc, now)
    record.due_date = base_date + timedelta(days=duration_days)
    record.renewal_count += 1

    await db.commit()
    return _record_to_response(record)


async def get_user_loans(
    db: AsyncSession, user_id: uuid.UUID, active_only: bool = False
) -> list[BorrowRecordResponse]:
    """Retrieve borrowing records for a specific user."""
    stmt = (
        select(BorrowRecord)
        .options(
            selectinload(BorrowRecord.user),
            selectinload(BorrowRecord.copy).selectinload(BookCopy.book),
        )
        .where(BorrowRecord.user_id == user_id)
    )
    if active_only:
        stmt = stmt.where(BorrowRecord.status == BorrowStatus.ACTIVE)

    stmt = stmt.order_by(BorrowRecord.created_at.desc())
    records = (await db.execute(stmt)).scalars().all()
    return [_record_to_response(r) for r in records]


async def list_circulation(
    db: AsyncSession,
    status_filter: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[BorrowRecordResponse], int]:
    """List circulation records with optional status filtering for librarian desk."""
    stmt = select(BorrowRecord).options(
        selectinload(BorrowRecord.user),
        selectinload(BorrowRecord.copy).selectinload(BookCopy.book),
    )
    count_stmt = select(func.count(BorrowRecord.id))

    if status_filter:
        now = datetime.now(timezone.utc)
        if status_filter == "overdue":
            cond = and_(BorrowRecord.status == BorrowStatus.ACTIVE, BorrowRecord.due_date < now)
        else:
            cond = BorrowRecord.status == BorrowStatus(status_filter)
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = (await db.execute(count_stmt)).scalar() or 0
    records = (
        await db.execute(
            stmt.order_by(BorrowRecord.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()

    return [_record_to_response(r) for r in records], total


async def get_summary(db: AsyncSession) -> CirculationSummary:
    """Get active, overdue, and returned summary counts."""
    now = datetime.now(timezone.utc)
    today_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)

    active_count = (
        await db.execute(
            select(func.count(BorrowRecord.id)).where(BorrowRecord.status == BorrowStatus.ACTIVE)
        )
    ).scalar() or 0

    overdue_count = (
        await db.execute(
            select(func.count(BorrowRecord.id)).where(
                and_(BorrowRecord.status == BorrowStatus.ACTIVE, BorrowRecord.due_date < now)
            )
        )
    ).scalar() or 0

    returned_today = (
        await db.execute(
            select(func.count(BorrowRecord.id)).where(
                and_(
                    BorrowRecord.status == BorrowStatus.RETURNED,
                    BorrowRecord.return_date >= today_start,
                )
            )
        )
    ).scalar() or 0

    return CirculationSummary(
        total_active_loans=active_count,
        total_overdue_loans=overdue_count,
        total_returned_today=returned_today,
    )
