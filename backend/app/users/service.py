"""User management service."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User, UserRole
from app.core.exceptions import NotFoundError


async def get_user_by_id(db: AsyncSession, user_id: uuid.UUID) -> User:
    """Get a user by ID."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User not found")
    return user


async def get_users(
    db: AsyncSession,
    page: int = 1,
    page_size: int = 20,
    role_filter: str | None = None,
    search: str | None = None,
) -> tuple[list[User], int]:
    """Get paginated user list with optional filters."""
    query = select(User)
    count_query = select(func.count(User.id))

    if role_filter:
        query = query.where(User.role == UserRole(role_filter))
        count_query = count_query.where(User.role == UserRole(role_filter))

    if search:
        pattern = f"%{search}%"
        query = query.where(User.name.ilike(pattern) | User.email.ilike(pattern))
        count_query = count_query.where(User.name.ilike(pattern) | User.email.ilike(pattern))

    total = (await db.execute(count_query)).scalar() or 0
    users = (
        await db.execute(
            query.order_by(User.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()

    return list(users), total


async def update_user_role(
    db: AsyncSession, user_id: uuid.UUID, new_role: str
) -> User:
    """Update a user's role."""
    user = await get_user_by_id(db, user_id)
    user.role = UserRole(new_role)
    await db.commit()
    await db.refresh(user)
    return user


async def update_user_status(
    db: AsyncSession, user_id: uuid.UUID, is_active: bool
) -> User:
    """Activate or deactivate a user."""
    user = await get_user_by_id(db, user_id)
    user.is_active = is_active
    await db.commit()
    await db.refresh(user)
    return user
