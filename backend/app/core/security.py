"""Security utilities: password hashing, JWT, token generation."""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt

try:
    from pwdlib import PasswordHash
    from pwdlib.hashers.argon2 import Argon2Hasher

    pwd_context = PasswordHash((Argon2Hasher(),))
except Exception:
    pwd_context = None

from app.core.config import get_settings

# ---- Password Hashing ----

def hash_password(password: str) -> str:
    """Hash a password using Argon2 (with PBKDF2-SHA256 fallback if argon2 is unavailable)."""
    if pwd_context is not None:
        try:
            return pwd_context.hash(password)
        except Exception:
            pass
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash."""
    if hashed_password.startswith("pbkdf2_sha256$"):
        try:
            _, salt, expected_hex = hashed_password.split("$", 2)
            dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 200_000)
            return secrets.compare_digest(dk.hex(), expected_hex)
        except Exception:
            return False
    if pwd_context is not None:
        return pwd_context.verify(plain_password, hashed_password)
    return False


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

    now = datetime.now(timezone.utc)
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
    except jwt.ExpiredSignatureError:
        raise ValueError("Token has expired")
    except jwt.InvalidTokenError as e:
        raise ValueError(f"Invalid token: {e}")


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
