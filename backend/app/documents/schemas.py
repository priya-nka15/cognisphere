"""Document schemas."""

from __future__ import annotations

import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class DocumentResponse(BaseModel):
    id: uuid.UUID
    title: str
    doc_type: str
    size_bytes: int
    is_authorized: bool
    authorized_at: datetime | None = None
    processing_status: str
    processing_error: str | None = None
    chunks_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


class DocumentChunkResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    chunk_index: int
    content: str
    page_number: int

    model_config = {"from_attributes": True}


class SemanticSearchResult(BaseModel):
    chunk_id: uuid.UUID
    document_id: uuid.UUID
    document_title: str
    content: str
    page_number: int
    similarity_score: float
