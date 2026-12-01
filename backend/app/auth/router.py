"""Authentication API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response

from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.schemas import (
    LoginRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RegisterRequest,
    RefreshResponse,
    TokenResponse,
    UserResponse,
)
from app.auth.service import AuthService
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import UnauthorizedError

from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=201)
async def register(data: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new user account."""
    user = await AuthService.register(db, data)
    return UserResponse.model_validate(user)


@router.post("/login", response_model=TokenResponse)
async def login(
    data: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Authenticate and receive access token + refresh cookie."""
    settings = get_settings()
    ip = request.client.host if request.client else ""
    user_agent = request.headers.get("user-agent", "")

    user, access_token, raw_refresh = await AuthService.login(db, data, ip, user_agent)

    # Set HttpOnly refresh token cookie
    response.set_cookie(
        key="refresh_token",
        value=raw_refresh,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/api/v1/auth",
        max_age=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )

    return TokenResponse(
        access_token=access_token,
        user=UserResponse.model_validate(user),
    )


@router.post("/refresh", response_model=RefreshResponse)
async def refresh_token(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Rotate refresh token and get new access token."""
    settings = get_settings()
    raw_refresh = request.cookies.get("refresh_token")
    if not raw_refresh:
        raise UnauthorizedError("No refresh token provided")

    access_token, new_raw_refresh = await AuthService.refresh(db, raw_refresh)

    response.set_cookie(
        key="refresh_token",
        value=new_raw_refresh,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/api/v1/auth",
        max_age=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )

    return RefreshResponse(access_token=access_token)


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Revoke refresh token and clear cookie."""
    raw_refresh = request.cookies.get("refresh_token")
    if raw_refresh:
        await AuthService.logout(db, raw_refresh)

    response.delete_cookie(
        key="refresh_token",
        path="/api/v1/auth",
    )
    return {"detail": "Logged out successfully"}


@router.post("/password-reset/request")
async def request_password_reset(
    data: PasswordResetRequest,
    db: AsyncSession = Depends(get_db),
):
    """Request a password reset token. Always returns 200 to avoid email enumeration."""
    token = await AuthService.request_password_reset(db, data.email)
    # In production, send token via email. For now, return it in dev mode.
    settings = get_settings()
    result = {"detail": "If the email exists, a reset link has been sent"}
    if settings.is_development and token:
        result["reset_token"] = token
    return result


@router.post("/password-reset/confirm")
async def confirm_password_reset(
    data: PasswordResetConfirm,
    db: AsyncSession = Depends(get_db),
):
    """Reset password using a valid reset token."""
    await AuthService.reset_password(db, data.token, data.new_password)
    return {"detail": "Password reset successful"}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Get current authenticated user profile."""
    return UserResponse.model_validate(current_user)
