"""Catalogue request/response schemas."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class BookCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    isbn: str | None = Field(None, max_length=20)
    subject: str | None = Field(None, max_length=255)
    description: str | None = None
    publisher: str | None = Field(None, max_length=255)
    publication_year: int | None = None
    classification: str | None = Field(None, max_length=100)
    author_names: list[str] = Field(default_factory=list)
    is_demo: bool = False


class BookUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=500)
    isbn: str | None = None
    subject: str | None = None
    description: str | None = None
    publisher: str | None = None
    publication_year: int | None = None
    classification: str | None = None
    author_names: list[str] | None = None


class AuthorResponse(BaseModel):
    id: uuid.UUID
    name: str
    model_config = {"from_attributes": True}


class BookCopyResponse(BaseModel):
    id: uuid.UUID
    book_id: uuid.UUID
    copy_number: int
    status: str
    location: str | None
    model_config = {"from_attributes": True}


class BookCopyCreate(BaseModel):
    copy_number: int
    location: str | None = None
    status: str = "available"


class BookResponse(BaseModel):
    id: uuid.UUID
    title: str
    isbn: str | None
    subject: str | None
    description: str | None
    publisher: str | None
    publication_year: int | None
    classification: str | None
    source: str
    is_demo: bool
    authors: list[AuthorResponse] = []
    copies: list[BookCopyResponse] = []
    available_copies: int = 0
    total_copies: int = 0
    created_at: datetime
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}

    @classmethod
    def from_book(cls, book) -> "BookResponse":
        """Build response from ORM book with computed availability."""
        copies = book.copies or []
        return cls(
            id=book.id,
            title=book.title,
            isbn=book.isbn,
            subject=book.subject,
            description=book.description,
            publisher=book.publisher,
            publication_year=book.publication_year,
            classification=book.classification,
            source=book.source,
            is_demo=book.is_demo,
            authors=[AuthorResponse.model_validate(a) for a in (book.authors or [])],
            copies=[BookCopyResponse.model_validate(c) for c in copies],
            available_copies=sum(1 for c in copies if c.status.value == "available"),
            total_copies=len(copies),
            created_at=book.created_at,
            updated_at=book.updated_at,
        )


class BookListResponse(BaseModel):
    books: list[BookResponse]
    total: int
    page: int
    page_size: int


class SubjectListResponse(BaseModel):
    subjects: list[str]
