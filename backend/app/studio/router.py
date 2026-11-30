"""AI Learning Studio API router."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.core.database import get_db
from app.studio import service as studio_service
from app.studio.schemas import (
    DocumentAskResponse,
    FlashcardsResponse,
    QuizResponse,
    SummaryResponse,
)

router = APIRouter(prefix="/api/v1/studio", tags=["studio"])


class DocumentAskRequest(BaseModel):
    document_id: uuid.UUID
    question: str


@router.post("/summary/{document_id}", response_model=SummaryResponse)
async def generate_summary_endpoint(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate study summary with key takeaways from an authorized academic document."""
    return await studio_service.generate_summary(db=db, document_id=document_id, user_id=current_user.id)


@router.post("/flashcards/{document_id}", response_model=FlashcardsResponse)
async def generate_flashcards_endpoint(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate revision flashcards grounded in document pages."""
    return await studio_service.generate_flashcards(db=db, document_id=document_id, user_id=current_user.id)


@router.post("/quiz/{document_id}", response_model=QuizResponse)
async def generate_quiz_endpoint(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate multiple-choice practice quiz with citations and explanations."""
    return await studio_service.generate_quiz(db=db, document_id=document_id, user_id=current_user.id)


@router.post("/ask", response_model=DocumentAskResponse)
async def ask_document_endpoint(
    payload: DocumentAskRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Targeted Q&A strictly grounded in a specific authorized academic document."""
    return await studio_service.ask_document(
        db=db,
        document_id=payload.document_id,
        question=payload.question,
        user_id=current_user.id,
    )
