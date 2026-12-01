"""User management schemas."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class UserRoleUpdate(BaseModel):
    role: Literal["student", "librarian", "admin"]


class UserStatusUpdate(BaseModel):
    is_active: bool


class UserListResponse(BaseModel):
    users: list[UserResponseItem]
    total: int
    page: int
    page_size: int


class UserResponseItem(BaseModel):
    id: uuid.UUID
    name: str
    usn: str | None = None
    email: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# Fix forward reference
UserListResponse.model_rebuild()
