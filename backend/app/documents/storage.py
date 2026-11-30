"""Document storage helper: secure local disk storage outside webroot."""

from __future__ import annotations

import os
import uuid

import aiofiles

MAX_FILE_SIZE = 25 * 1024 * 1024  # 25MB
ALLOWED_MIME_TYPES = ["application/pdf"]
UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "storage", "documents"))


def ensure_upload_dir() -> str:
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    return UPLOAD_DIR


async def save_uploaded_file(file_bytes: bytes, original_filename: str) -> tuple[str, int]:
    """Save document to disk with random UUID filename."""
    ensure_upload_dir()
    size = len(file_bytes)
    if size > MAX_FILE_SIZE:
        raise ValueError(f"File size exceeds maximum limit of 25MB (got {size / 1024 / 1024:.2f} MB)")

    ext = os.path.splitext(original_filename)[1].lower() or ".pdf"
    file_id = str(uuid.uuid4())
    stored_path = os.path.join(UPLOAD_DIR, f"{file_id}{ext}")

    async with aiofiles.open(stored_path, "wb") as f:
        await f.write(file_bytes)

    return stored_path, size
