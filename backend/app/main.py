"""FastAPI application factory."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.database import init_db
from app.core.exceptions import AppException
from app.core.logging import get_logger, setup_logging
from app.core.request_id import RequestIDMiddleware

logger = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: startup and shutdown events."""
    setup_logging()
    logger.info("Starting Open Library Studio...")
    await init_db()
    logger.info("Database initialized")
    yield
    logger.info("Shutting down Open Library Studio...")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.VERSION,
        description="AI-Powered Smart Library Management and Automation Platform",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # ---- Middleware ----
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RequestIDMiddleware)

    # ---- Exception Handlers ----
    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "error_code": exc.error_code},
        )

    @app.exception_handler(Exception)
    async def generic_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.error(f"Unhandled exception: {exc}", exc_info=True)
        detail = (
            f"{type(exc).__name__}: {exc}"
            if settings.is_development
            else "An unexpected error occurred"
        )
        return JSONResponse(
            status_code=500,
            content={"detail": detail, "error_code": "INTERNAL_ERROR"},
        )

    # ---- Routers ----
    from app.health.router import router as health_router
    from app.auth.router import router as auth_router
    from app.users.router import router as users_router
    from app.audit.router import router as audit_router
    from app.catalogue.router import router as catalogue_router
    from app.circulation.router import router as circulation_router
    from app.search.router import router as search_router
    from app.documents.router import router as documents_router
    from app.agents.router import router as agents_router
    from app.analytics.router import router as analytics_router
    from app.studio.router import router as studio_router
    from app.notifications.router import router as notifications_router
    from app.jobs.router import router as jobs_router

    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(users_router)
    app.include_router(audit_router)
    app.include_router(catalogue_router)
    app.include_router(circulation_router)
    app.include_router(search_router)
    app.include_router(documents_router)
    app.include_router(agents_router)
    app.include_router(analytics_router)
    app.include_router(studio_router)
    app.include_router(notifications_router)
    app.include_router(jobs_router)

    return app


app = create_app()
