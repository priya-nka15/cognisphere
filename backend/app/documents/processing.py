"""Document processing service: PDF parsing, chunking, and embedding generation."""

from __future__ import annotations

import os
import uuid
from typing import Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.embedding_client import get_embedding_client
from app.documents.models import Document, DocumentChunk, ProcessingStatus


def chunk_text(text: str, chunk_size: int = 600, overlap: int = 100) -> list[str]:
    """Split text into overlapping chunks of approximately chunk_size characters."""
    words = text.split()
    chunks = []
    current_words = []
    current_len = 0

    for word in words:
        current_words.append(word)
        current_len += len(word) + 1
        if current_len >= chunk_size:
            chunks.append(" ".join(current_words))
            # Keep overlap words
            overlap_words = []
            overlap_len = 0
            for w in reversed(current_words):
                overlap_words.insert(0, w)
                overlap_len += len(w) + 1
                if overlap_len >= overlap:
                    break
            current_words = overlap_words
            current_len = overlap_len

    if current_words:
        chunks.append(" ".join(current_words))
    return chunks or [text]


async def process_document_pdf(db: AsyncSession, document_id: uuid.UUID) -> int:
    """Extract text from PDF pages, split into chunks, compute embeddings, and store."""
    doc = (await db.execute(select(Document).where(Document.id == document_id))).scalar_one_or_none()
    if not doc:
        return 0

    doc.processing_status = ProcessingStatus.PROCESSING
    await db.commit()

    try:
        import fitz  # PyMuPDF

        if not os.path.exists(doc.file_path):
            raise FileNotFoundError(f"Document file not found at {doc.file_path}")

        pdf = fitz.open(doc.file_path)
        chunks_to_add = []
        chunk_idx = 0

        embedder = get_embedding_client()
        texts_to_embed = []
        metadata_list = []

        for page_num in range(len(pdf)):
            page = pdf[page_num]
            text = page.get_text("text").strip()
            if not text:
                continue

            sub_chunks = chunk_text(text)
            for chunk_content in sub_chunks:
                texts_to_embed.append(chunk_content)
                metadata_list.append((chunk_idx, page_num + 1))
                chunk_idx += 1

        # Generate embeddings in batch
        embeddings = await embedder.embed(texts_to_embed) if texts_to_embed else []

        for i, (idx, page_number) in enumerate(metadata_list):
            chunk = DocumentChunk(
                document_id=doc.id,
                chunk_index=idx,
                content=texts_to_embed[i],
                page_number=page_number,
                embedding=embeddings[i] if i < len(embeddings) else None,
            )
            db.add(chunk)

        doc.processing_status = ProcessingStatus.COMPLETED
        doc.processing_error = None
        await db.commit()
        return len(texts_to_embed)

    except Exception as e:
        doc.processing_status = ProcessingStatus.FAILED
        doc.processing_error = str(e)
        await db.commit()
        raise e
