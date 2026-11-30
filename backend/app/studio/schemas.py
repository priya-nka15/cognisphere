"""AI Learning Studio schemas: Flashcards, Quizzes, Summaries, and Grounded Q&A."""

from __future__ import annotations

import uuid
from pydantic import BaseModel, Field


class SummaryResponse(BaseModel):
    document_id: uuid.UUID
    document_title: str
    summary: str
    key_takeaways: list[str]
    source_pages: list[int]
    provider_used: str = "mock"


class Flashcard(BaseModel):
    id: str
    question: str
    answer: str
    page_number: int


class FlashcardsResponse(BaseModel):
    document_id: uuid.UUID
    document_title: str
    flashcards: list[Flashcard]
    provider_used: str = "mock"


class QuizOption(BaseModel):
    id: str
    text: str


class QuizQuestion(BaseModel):
    id: str
    question: str
    options: list[QuizOption]
    correct_option_id: str
    explanation: str
    page_number: int


class QuizResponse(BaseModel):
    document_id: uuid.UUID
    document_title: str
    questions: list[QuizQuestion]
    provider_used: str = "mock"


class DocumentAskResponse(BaseModel):
    answer: str
    document_title: str
    page_number: int
    citation_excerpt: str
    provider_used: str = "mock"
