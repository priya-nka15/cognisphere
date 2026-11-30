"""Custom application exceptions."""

from __future__ import annotations


class AppException(Exception):  # noqa: N818
    """Base application exception with HTTP status code."""

    def __init__(
        self,
        status_code: int = 500,
        detail: str = "An unexpected error occurred",
        error_code: str = "INTERNAL_ERROR",
    ) -> None:
        self.status_code = status_code
        self.detail = detail
        self.error_code = error_code
        super().__init__(detail)


class NotFoundError(AppException):
    def __init__(self, detail: str = "Resource not found") -> None:
        super().__init__(status_code=404, detail=detail, error_code="NOT_FOUND")


class ConflictError(AppException):
    def __init__(self, detail: str = "Resource conflict") -> None:
        super().__init__(status_code=409, detail=detail, error_code="CONFLICT")


class ForbiddenError(AppException):
    def __init__(self, detail: str = "Access denied") -> None:
        super().__init__(status_code=403, detail=detail, error_code="FORBIDDEN")


class UnauthorizedError(AppException):
    def __init__(self, detail: str = "Authentication required") -> None:
        super().__init__(status_code=401, detail=detail, error_code="UNAUTHORIZED")


class ValidationError(AppException):
    def __init__(self, detail: str = "Validation error") -> None:
        super().__init__(status_code=422, detail=detail, error_code="VALIDATION_ERROR")


class NotConfiguredError(AppException):
    def __init__(self, detail: str = "Service not configured") -> None:
        super().__init__(status_code=503, detail=detail, error_code="NOT_CONFIGURED")


class ProviderError(AppException):
    def __init__(self, detail: str = "External provider error") -> None:
        super().__init__(status_code=502, detail=detail, error_code="PROVIDER_ERROR")
