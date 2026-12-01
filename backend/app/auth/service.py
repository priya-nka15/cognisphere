"""Authentication service with login, register, token rotation, and lockout."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import PasswordResetToken, RefreshToken, User, UserRole
from app.auth.schemas import LoginRequest, RegisterRequest
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.logging import get_logger
from app.core.security import (
    create_access_token,
    generate_password_reset_token,
    generate_refresh_token,
    hash_ip,
    hash_password,
    hash_token,
    hash_user_agent,
    verify_password,
)
from app.core.config import get_settings

logger = get_logger("auth.service")

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_MINUTES = 15


def _ensure_utc(dt: datetime) -> datetime:
    """Ensure a datetime is timezone-aware UTC (handles SQLite naive datetimes)."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


class AuthService:
    """Handles authentication operations."""

    @staticmethod
    async def register(db: AsyncSession, data: RegisterRequest) -> User:
        """Register a new user."""
        normalized_email = data.email.strip().lower()
        # Check email uniqueness
        existing = await db.execute(select(User).where(User.email == normalized_email))
        if existing.scalar_one_or_none():
            raise ConflictError("An account with this email already exists")

        normalized_usn = data.usn.strip().upper() if data.usn and data.usn.strip() else None
        if normalized_usn:
            existing_usn = await db.execute(select(User).where(User.usn == normalized_usn))
            if existing_usn.scalar_one_or_none():
                raise ConflictError(f"An account with USN '{normalized_usn}' already exists")

        user = User(
            name=data.name.strip(),
            usn=normalized_usn,
            email=normalized_email,
            password_hash=hash_password(data.password),
            role=UserRole.STUDENT,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

        logger.info("User registered", extra={"user_id": str(user.id), "email": user.email})
        return user

    @staticmethod
    async def login(
        db: AsyncSession,
        data: LoginRequest,
        ip: str = "",
        user_agent: str = "",
    ) -> tuple[User, str, str]:
        """Authenticate user and return (user, access_token, raw_refresh_token)."""
        settings = get_settings()

        # Find user by email or USN (case-insensitive)
        identifier = data.email.strip()
        if "@" in identifier:
            result = await db.execute(select(User).where(User.email == identifier.lower()))
        else:
            from sqlalchemy import func
            result = await db.execute(select(User).where(func.upper(User.usn) == identifier.upper()))
        user = result.scalar_one_or_none()

        if not user:
            raise UnauthorizedError("Invalid email or password")

        if not user.is_active:
            raise UnauthorizedError("Account is deactivated")

        # Check lockout
        now = datetime.now(timezone.utc)
        if user.locked_until:
            locked_until = (
                user.locked_until.replace(tzinfo=timezone.utc)
                if user.locked_until.tzinfo is None
                else user.locked_until
            )
            if locked_until > now:
                remaining = int((locked_until - now).total_seconds() / 60) + 1
                raise UnauthorizedError(
                    f"Account is locked. Try again in {remaining} minute(s)"
                )

        # Verify password
        if not verify_password(data.password, user.password_hash):
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= MAX_LOGIN_ATTEMPTS:
                user.locked_until = now + timedelta(minutes=LOCKOUT_MINUTES)
                logger.warning("Account locked", extra={"user_id": str(user.id)})
            await db.commit()
            raise UnauthorizedError("Invalid email or password")

        # Success — reset counters
        user.failed_login_attempts = 0
        user.locked_until = None

        # Create tokens
        access_token = create_access_token(user.id, user.role.value)

        raw_refresh, hashed_refresh = generate_refresh_token()
        family_id = uuid.uuid4()

        refresh_token = RefreshToken(
            user_id=user.id,
            token_hash=hashed_refresh,
            family_id=family_id,
            expires_at=now + timedelta(days=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS),
            ip_hash=hash_ip(ip) if ip else None,
            user_agent_hash=hash_user_agent(user_agent) if user_agent else None,
        )
        db.add(refresh_token)
        await db.commit()

        logger.info("User logged in", extra={"user_id": str(user.id)})
        return user, access_token, raw_refresh

    @staticmethod
    async def refresh(db: AsyncSession, raw_refresh_token: str) -> tuple[str, str]:
        """Rotate refresh token. Returns (access_token, new_raw_refresh_token)."""
        settings = get_settings()
        token_hash = hash_token(raw_refresh_token)
        now = datetime.now(timezone.utc)

        result = await db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        token = result.scalar_one_or_none()

        if not token:
            raise UnauthorizedError("Invalid refresh token")

        # REUSE DETECTION: If token is already revoked, the family is compromised
        if token.revoked_at is not None:
            logger.warning(
                "Refresh token reuse detected — revoking family",
                extra={"family_id": str(token.family_id), "user_id": str(token.user_id)},
            )
            await db.execute(
                update(RefreshToken)
                .where(RefreshToken.family_id == token.family_id)
                .values(revoked_at=now)
            )
            await db.commit()
            raise UnauthorizedError("Refresh token reuse detected. Please log in again")

        # Check expiry
        if _ensure_utc(token.expires_at) < now:
            raise UnauthorizedError("Refresh token has expired")

        # Load user
        user_result = await db.execute(select(User).where(User.id == token.user_id))
        user = user_result.scalar_one_or_none()
        if not user or not user.is_active:
            raise UnauthorizedError("User not found or deactivated")

        # Rotate: revoke old, create new in same family
        token.revoked_at = now

        raw_new, hashed_new = generate_refresh_token()
        new_token = RefreshToken(
            user_id=user.id,
            token_hash=hashed_new,
            family_id=token.family_id,
            expires_at=now + timedelta(days=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS),
            ip_hash=token.ip_hash,
            user_agent_hash=token.user_agent_hash,
        )
        db.add(new_token)
        token.replaced_by_id = new_token.id

        access_token = create_access_token(user.id, user.role.value)
        await db.commit()

        return access_token, raw_new

    @staticmethod
    async def logout(db: AsyncSession, raw_refresh_token: str) -> None:
        """Revoke a refresh token."""
        token_hash = hash_token(raw_refresh_token)
        result = await db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        token = result.scalar_one_or_none()
        if token and token.revoked_at is None:
            token.revoked_at = datetime.now(timezone.utc)
            await db.commit()

    @staticmethod
    async def request_password_reset(db: AsyncSession, email: str) -> str | None:
        """Create a password reset token. Returns raw token or None if user not found."""
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
        if not user:
            return None

        raw_token, hashed = generate_password_reset_token()
        reset = PasswordResetToken(
            user_id=user.id,
            token_hash=hashed,
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        db.add(reset)
        await db.commit()
        return raw_token

    @staticmethod
    async def reset_password(db: AsyncSession, raw_token: str, new_password: str) -> None:
        """Reset password using a valid reset token."""
        token_hash = hash_token(raw_token)
        now = datetime.now(timezone.utc)

        result = await db.execute(
            select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        )
        reset = result.scalar_one_or_none()

        if not reset:
            raise UnauthorizedError("Invalid reset token")
        if reset.used_at is not None:
            raise UnauthorizedError("Reset token has already been used")
        if _ensure_utc(reset.expires_at) < now:
            raise UnauthorizedError("Reset token has expired")

        # Update password
        user_result = await db.execute(select(User).where(User.id == reset.user_id))
        user = user_result.scalar_one_or_none()
        if not user:
            raise UnauthorizedError("User not found")

        user.password_hash = hash_password(new_password)
        reset.used_at = now

        # Revoke all refresh tokens for this user
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await db.commit()
        logger.info("Password reset completed", extra={"user_id": str(user.id)})
