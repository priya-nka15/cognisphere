"""Circulation request and response schemas."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class IssueRequest(BaseModel):
    user_id: uuid.UUID = Field(..., description="ID of student/member borrowing the book")
    copy_id: uuid.UUID = Field(..., description="ID of book copy to issue")
    duration_days: int = Field(14, ge=1, le=60, description="Borrowing duration in days (default 14)")


class ReturnRequest(BaseModel):
    copy_id: uuid.UUID = Field(..., description="ID of book copy being returned")


class RenewRequest(BaseModel):
    record_id: uuid.UUID = Field(..., description="ID of active borrowing record to renew")
    duration_days: int = Field(14, ge=1, le=30, description="Additional days to extend due date")


class BorrowRecordResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str | None = None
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
