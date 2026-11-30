"""Document management service: upload, authorization, and semantic cosine similarity search."""

from __future__ import annotations

import math
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.embedding_client import get_embedding_client
from app.core.exceptions import ForbiddenError, NotFoundError
from app.documents.models import DocType, Document, DocumentAccessLog, DocumentChunk, ProcessingStatus
from app.documents.processing import process_document_pdf
from app.documents.schemas import DocumentResponse, SemanticSearchResult


def cosine_similarity(vec1: list[float], vec2: list[float]) -> float:
    """Compute cosine similarity between two float vectors."""
    if not vec1 or not vec2 or len(vec1) != len(vec2):
        return 0.0
    dot = sum(a * b for a, b in zip(vec1, vec2))
    mag1 = math.sqrt(sum(a * a for a in vec1))
    mag2 = math.sqrt(sum(b * b for b in vec2))
    if mag1 == 0 or mag2 == 0:
        return 0.0
    return dot / (mag1 * mag2)


async def upload_document(
    db: AsyncSession,
    title: str,
    doc_type: str,
    file_path: str,
    size_bytes: int,
    user_id: uuid.UUID | None,
) -> DocumentResponse:
    doc = Document(
        title=title,
        doc_type=DocType(doc_type),
        file_path=file_path,
        size_bytes=size_bytes,
        uploaded_by_id=user_id,
        is_authorized=False,
        processing_status=ProcessingStatus.PENDING,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return DocumentResponse.model_validate(doc)


async def authorize_document(
    db: AsyncSession, document_id: uuid.UUID, librarian_id: uuid.UUID
) -> DocumentResponse:
    doc = (await db.execute(select(Document).where(Document.id == document_id))).scalar_one_or_none()
    if not doc:
        raise NotFoundError("Document not found")

    doc.is_authorized = True
    doc.authorized_by_id = librarian_id
    doc.authorized_at = datetime.now(timezone.utc)
    await db.commit()

    # Trigger background/sync PDF parsing and vector generation
    await process_document_pdf(db, document_id)

    # Refresh with chunks loaded
    res = await db.execute(
        select(Document).options(selectinload(Document.chunks)).where(Document.id == document_id)
    )
    reloaded = res.scalar_one()
    resp = DocumentResponse.model_validate(reloaded)
    resp.chunks_count = len(reloaded.chunks)
    return resp


async def list_documents(
    db: AsyncSession, doc_type: str | None = None, authorized_only: bool = True
) -> list[DocumentResponse]:
    stmt = select(Document).options(selectinload(Document.chunks))
    if authorized_only:
        stmt = stmt.where(Document.is_authorized == True)
    if doc_type:
        stmt = stmt.where(Document.doc_type == DocType(doc_type))

    stmt = stmt.order_by(Document.created_at.desc())
    docs = (await db.execute(stmt)).scalars().all()

    result = []
    for d in docs:
        item = DocumentResponse.model_validate(d)
        item.chunks_count = len(d.chunks)
        result.append(item)
    return result


async def semantic_search(
    db: AsyncSession,
    query: str,
    doc_type: str | None = None,
    document_id: uuid.UUID | None = None,
    top_k: int = 5,
    user_id: uuid.UUID | None = None,
) -> list[SemanticSearchResult]:
    """Retrieve top-K most semantically relevant chunks across authorized documents."""
    embedder = get_embedding_client()
    query_vector = (await embedder.embed([query]))[0]

    stmt = (
        select(DocumentChunk)
        .join(Document)
        .options(selectinload(DocumentChunk.document))
        .where(Document.is_authorized == True)
    )
    if doc_type:
        stmt = stmt.where(Document.doc_type == DocType(doc_type))
    if document_id:
        stmt = stmt.where(Document.id == document_id)

    chunks = (await db.execute(stmt)).scalars().all()

    scored = []
    for ch in chunks:
        if ch.embedding:
            score = cosine_similarity(query_vector, ch.embedding)
            scored.append((score, ch))

    scored.sort(key=lambda x: x[0], reverse=True)
    top_results = scored[:top_k]

    # Log access
    if user_id and top_results:
        log = DocumentAccessLog(
            document_id=top_results[0][1].document_id,
            user_id=user_id,
            action="semantic_search",
        )
        db.add(log)
        await db.commit()

    return [
        SemanticSearchResult(
            chunk_id=ch.id,
            document_id=ch.document_id,
            document_title=ch.document.title,
            content=ch.content,
            page_number=ch.page_number,
            similarity_score=round(score, 4),
        )
        for score, ch in top_results
    ]
