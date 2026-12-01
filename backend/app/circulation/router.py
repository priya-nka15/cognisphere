"""Circulation API router for issue, return, renewal, and loan tracking."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit.service import log_action
from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.circulation import service as circ_service
from app.circulation.photo_verifier import verify_gps_book_photo
from app.circulation.schemas import (
    BorrowRecordResponse,
    CirculationListResponse,
    CirculationSummary,
    IssueRequest,
    RenewRequest,
    ReturnRequest,
)
from app.core.database import get_db

router = APIRouter(prefix="/api/v1/circulation", tags=["circulation"])


@router.post("/issue", response_model=BorrowRecordResponse, status_code=status.HTTP_201_CREATED)
async def issue_book_endpoint(
    payload: IssueRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Issue a book copy to a student/member (Librarian/Admin)."""
    record = await circ_service.issue_book(
        db=db,
        user_id=payload.user_id,
        usn=payload.usn,
        copy_id=payload.copy_id,
        duration_days=payload.duration_days,
        issued_by_id=current_user.id,
    )
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="circulation.issue",
        resource_type="borrow_record",
        resource_id=str(record.id),
        metadata={
            "user_id": str(record.user_id),
            "usn": payload.usn,
            "copy_id": str(payload.copy_id),
            "due_date": record.due_date.isoformat(),
        },
    )
    return record


@router.post("/return", response_model=BorrowRecordResponse)
async def return_book_endpoint(
    payload: ReturnRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Process a book return at circulation desk with borrower, GPS & photo verification."""
    record = await circ_service.return_book(db=db, copy_id=payload.copy_id)
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="circulation.return",
        resource_type="borrow_record",
        resource_id=str(record.id),
        metadata={
            "copy_id": str(payload.copy_id),
            "verified_usn": payload.verified_usn,
            "gps_coords": payload.gps_coords,
            "photo_attached": payload.photo_attached,
            "condition_notes": payload.condition_notes,
        },
    )
    return record


@router.post("/renew", response_model=BorrowRecordResponse)
async def renew_book_endpoint(
    payload: RenewRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Renew an active loan directly at the library desk (Librarian/Admin only)."""
    record = await circ_service.renew_book(
        db=db,
        record_id=payload.record_id,
        duration_days=payload.duration_days,
        user_id=None,
        reject_overdue=False,
    )
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="circulation.renew",
        resource_type="borrow_record",
        resource_id=str(record.id),
        metadata={
            "new_due_date": record.due_date.isoformat(),
            "online_student_renewal": False,
            "condition_notes": payload.condition_notes,
        },
    )
    return record


@router.post("/renew-online", response_model=BorrowRecordResponse)
async def renew_online_with_photo_endpoint(
    record_id: uuid.UUID = Form(...),
    duration_days: int = Form(14, ge=1, le=30),
    gps_coords: str | None = Form(None),
    condition_notes: str | None = Form(None),
    photo: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Renew an active loan online by verifying book name & photo timing from uploaded GPS photo."""
    is_student = current_user.role.value == "student"
    user_id_restriction = current_user.id if is_student else None

    book_title, author_names = await circ_service.validate_renewable_record(
        db=db,
        record_id=record_id,
        user_id=user_id_restriction,
        reject_overdue=is_student,
    )

    photo_bytes = await photo.read()
    verification = await verify_gps_book_photo(
        photo_bytes,
        book_title,
        author_names=author_names,
    )

    record = await circ_service.renew_book(
        db=db,
        record_id=record_id,
        duration_days=duration_days,
        user_id=user_id_restriction,
        reject_overdue=is_student,
    )
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="circulation.renew_online",
        resource_type="borrow_record",
        resource_id=str(record.id),
        metadata={
            "new_due_date": record.due_date.isoformat(),
            "online_student_renewal": is_student,
            "gps_coords": gps_coords,
            "matched_title_tokens": verification.matched_tokens,
            "verified_timestamp": verification.verified_timestamp.isoformat(),
            "timestamp_source": verification.timestamp_source,
            "condition_notes": condition_notes,
        },
    )
    return record


@router.get("/my-loans", response_model=list[BorrowRecordResponse])
async def get_my_loans(
    active_only: bool = Query(False, description="Filter for active loans only"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve personal borrowing history and active loans for logged-in user."""
    return await circ_service.get_user_loans(db=db, user_id=current_user.id, active_only=active_only)


@router.get("/desk", response_model=CirculationListResponse)
async def list_circulation_desk(
    status_filter: str | None = Query(None, pattern="^(active|returned|overdue)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("librarian", "admin")),
):
    """List all circulation records for staff desk monitoring."""
    records, total = await circ_service.list_circulation(
        db=db,
        status_filter=status_filter,
        page=page,
        page_size=page_size,
    )
    return CirculationListResponse(
        records=records,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/summary", response_model=CirculationSummary)
async def get_circulation_summary(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("librarian", "admin")),
):
    """Get high-level summary counters for circulation desk."""
    return await circ_service.get_summary(db=db)
