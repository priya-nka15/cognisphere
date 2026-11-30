"""Structured JSON logging configuration."""

from __future__ import annotations

import logging
import json
import sys
from datetime import datetime, timezone

from app.core.config import get_settings


SENSITIVE_FIELDS = {"password", "token", "secret", "api_key", "authorization", "cookie"}


class JSONFormatter(logging.Formatter):
    """Format log records as JSON lines."""

    def format(self, record: logging.LogRecord) -> str:
        log_data = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }
        if record.exc_info and record.exc_info[1]:
            log_data["exception"] = str(record.exc_info[1])
        # Filter sensitive fields from extra data
        for key, value in record.__dict__.items():
            if key.startswith("_") or key in logging.LogRecord(
                "", 0, "", 0, "", (), None
            ).__dict__:
                continue
            if any(s in key.lower() for s in SENSITIVE_FIELDS):
                log_data[key] = "***REDACTED***"
            else:
                log_data[key] = value
        return json.dumps(log_data, default=str)


def setup_logging() -> None:
    """Configure application-wide structured logging."""
    settings = get_settings()
    root_logger = logging.getLogger()
    root_logger.setLevel(getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO))

    # Remove existing handlers
    root_logger.handlers.clear()

    handler = logging.StreamHandler(sys.stdout)
    if settings.is_development:
        handler.setFormatter(
            logging.Formatter("%(asctime)s | %(levelname)-8s | %(name)s | %(message)s")
        )
    else:
        handler.setFormatter(JSONFormatter())
    root_logger.addHandler(handler)

    # Quiet noisy libraries
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)


def get_logger(name: str) -> logging.Logger:
    """Get a named logger."""
    return logging.getLogger(f"ols.{name}")
