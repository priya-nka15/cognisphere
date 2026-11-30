"""Authentication dependencies for FastAPI routes."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from typing import Any

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User, UserRole
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> User:
    """Extract and validate JWT, return the authenticated user."""
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise UnauthorizedError("Missing or invalid Authorization header")

    token = auth_header[7:]  # Strip "Bearer "
    try:
        payload = decode_access_token(token)
    except ValueError as e:
        raise UnauthorizedError(str(e)) from e

    user_id = payload.get("sub")
    if not user_id:
        raise UnauthorizedError("Invalid token payload")

    try:
        uid = uuid.UUID(user_id)
    except ValueError as e:
        raise UnauthorizedError("Invalid user ID in token") from e

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()

    if not user:
        raise UnauthorizedError("User not found")
    if not user.is_active:
        raise UnauthorizedError("Account is deactivated")

    return user


def require_role(*roles: str | UserRole) -> Callable[..., Any]:
    """Dependency factory that checks user role."""
    role_values = {r.value if isinstance(r, UserRole) else r for r in roles}

    async def _check_role(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role.value not in role_values:
            raise ForbiddenError("You do not have permission to perform this action")
        return current_user

    return _check_role


# Alias
require_any_role = require_role
