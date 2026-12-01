"""Circulation request and response schemas."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class IssueRequest(BaseModel):
    user_id: uuid.UUID | None = Field(None, description="ID of student/member borrowing the book")
    usn: str | None = Field(None, description="Student USN (e.g. 1RN24CS001)")
    copy_id: uuid.UUID = Field(..., description="ID of book copy to issue")
    duration_days: int = Field(14, ge=1, le=60, description="Borrowing duration in days (default 14)")


class ReturnRequest(BaseModel):
    copy_id: uuid.UUID = Field(..., description="ID of book copy being returned")
    verified_usn: str | None = Field(None, description="USN of person returning the book")
    gps_coords: str | None = Field(None, description="GPS coordinates at return")
    photo_attached: bool = Field(False, description="Whether book condition photo was captured")
    condition_notes: str | None = Field(None, description="Physical condition review notes")


class RenewRequest(BaseModel):
    record_id: uuid.UUID = Field(..., description="ID of active borrowing record to renew")
    duration_days: int = Field(14, ge=1, le=30, description="Additional days to extend due date")
    gps_coords: str | None = Field(None, description="GPS coordinates at renewal (required for student online renewal)")
    photo_attached: bool = Field(False, description="Whether book condition photo was captured (required for student online renewal)")
    condition_notes: str | None = Field(None, description="Physical condition review notes")


class BorrowRecordResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str | None = None
    user_usn: str | None = None
    user_email: str | None = None
    copy_id: uuid.UUID
    book_id: uuid.UUID | None = None
    book_title: str | None = None
    copy_number: int | None = None
    borrow_date: datetime
    due_date: datetime
    return_date: datetime | None = None
    renewal_count: int
    status: str
    is_overdue: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


class CirculationListResponse(BaseModel):
    records: list[BorrowRecordResponse]
    total: int
    page: int
    page_size: int


class CirculationSummary(BaseModel):
    total_active_loans: int
    total_overdue_loans: int
    total_returned_today: int
