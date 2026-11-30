"""Security utilities: password hashing, JWT, token generation."""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

from app.core.config import get_settings

pwd_context = PasswordHash((Argon2Hasher(),))

# ---- Password Hashing ----

def hash_password(password: str) -> str:
    """Hash a password using Argon2."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash."""
    return pwd_context.verify(plain_password, hashed_password)


# ---- JWT Tokens ----

def create_access_token(
    user_id: uuid.UUID,
    role: str,
    expires_delta: timedelta | None = None,
) -> str:
    """Create a JWT access token."""
    settings = get_settings()
    if expires_delta is None:
        expires_delta = timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)

    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + expires_delta,
        "type": "access",
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        if payload.get("type") != "access":
            raise ValueError("Invalid token type")
        return payload
    except jwt.ExpiredSignatureError as e:
        raise ValueError("Token has expired") from e
    except jwt.InvalidTokenError as e:
        raise ValueError(f"Invalid token: {e}") from e


# ---- Refresh Tokens ----

def generate_refresh_token() -> tuple[str, str]:
    """Generate a refresh token and its hash. Returns (raw_token, hashed_token)."""
    raw_token = secrets.token_urlsafe(64)
    hashed = hash_token(raw_token)
    return raw_token, hashed


def hash_token(token: str) -> str:
    """Hash a token using SHA-256."""
    return hashlib.sha256(token.encode()).hexdigest()


# ---- Password Reset Tokens ----

def generate_password_reset_token() -> tuple[str, str]:
    """Generate a password reset token. Returns (raw_token, hashed_token)."""
    raw_token = secrets.token_urlsafe(48)
    hashed = hash_token(raw_token)
    return raw_token, hashed


# ---- IP / User Agent Hashing ----

_HASH_SALT = "ols-privacy-salt-2026"


def hash_ip(ip: str) -> str:
    """One-way hash of an IP address for privacy."""
    return hashlib.sha256(f"{_HASH_SALT}:{ip}".encode()).hexdigest()[:16]


def hash_user_agent(user_agent: str) -> str:
    """One-way hash of a user agent string."""
    return hashlib.sha256(f"{_HASH_SALT}:{user_agent}".encode()).hexdigest()[:16]
