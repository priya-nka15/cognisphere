"""User management API routes."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query

from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.auth.schemas import UserResponse, UserUpdate
from app.core.database import get_db
from app.users.schemas import UserListResponse, UserResponseItem, UserRoleUpdate, UserStatusUpdate
from app.users import service as user_service

router = APIRouter(prefix="/api/v1/users", tags=["users"])


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(current_user: User = Depends(get_current_user)):
    """Get current user profile."""
    return UserResponse.model_validate(current_user)


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user's profile."""
    if data.name is not None:
        current_user.name = data.name
    await db.commit()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.get("", response_model=UserListResponse)
async def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    role: str | None = Query(None),
    search: str | None = Query(None),
    _admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """List all users (admin only)."""
    users, total = await user_service.get_users(db, page, page_size, role, search)
    return UserListResponse(
        users=[UserResponseItem.model_validate(u) for u in users],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.put("/{user_id}/role", response_model=UserResponse)
async def update_role(
    user_id: uuid.UUID,
    data: UserRoleUpdate,
    _admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """Update a user's role (admin only)."""
    user = await user_service.update_user_role(db, user_id, data.role)
    return UserResponse.model_validate(user)


@router.put("/{user_id}/status", response_model=UserResponse)
async def update_status(
    user_id: uuid.UUID,
    data: UserStatusUpdate,
    _admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """Activate or deactivate a user (admin only)."""
    user = await user_service.update_user_status(db, user_id, data.is_active)
    return UserResponse.model_validate(user)
