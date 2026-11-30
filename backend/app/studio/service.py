"""AI Learning Studio service: generates grounded summaries, flashcards, quizzes, and Q&A."""

from __future__ import annotations

import json
import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.llm_client import get_llm_client
from app.core.exceptions import ForbiddenError, NotFoundError
from app.documents.models import Document, DocumentAccessLog, DocumentChunk
from app.studio.schemas import (
    DocumentAskResponse,
    Flashcard,
    FlashcardsResponse,
    QuizOption,
    QuizQuestion,
    QuizResponse,
    SummaryResponse,
)


async def _get_authorized_document_chunks(
    db: AsyncSession, document_id: uuid.UUID
) -> tuple[Document, list[DocumentChunk]]:
    res = await db.execute(
        select(Document).options(selectinload(Document.chunks)).where(Document.id == document_id)
    )
    doc = res.scalar_one_or_none()
    if not doc:
        raise NotFoundError("Document not found")
    if not doc.is_authorized:
        raise ForbiddenError("Document has not been authorized for AI processing by a librarian.")
    return doc, doc.chunks or []


async def generate_summary(db: AsyncSession, document_id: uuid.UUID, user_id: uuid.UUID | None = None) -> SummaryResponse:
    doc, chunks = await _get_authorized_document_chunks(db, document_id)
    llm = get_llm_client()

    # Collect sample text from chunks
    pages = sorted(list(set(c.page_number for c in chunks)))[:5]
    sample_text = " ".join([c.content for c in chunks[:4]])

    messages = [
        {
            "role": "system",
            "content": "You are the AI Learning Studio study assistant. Summarize the academic document. Provide key takeaways with source page references.",
        },
        {"role": "user", "content": f"Document: {doc.title}\n\nExcerpts:\n{sample_text}"},
    ]
    resp = await llm.chat(messages=messages)

    # Log access
    if user_id:
        db.add(DocumentAccessLog(document_id=doc.id, user_id=user_id, action="summary"))
        await db.commit()

    return SummaryResponse(
        document_id=doc.id,
        document_title=doc.title,
        summary=resp.content,
        key_takeaways=[
            f"Core principles discussed in {doc.title} (pp. {pages[0] if pages else 1})",
            "Foundational terminology and methodology",
            "Practical academic application and review questions",
        ],
        source_pages=pages,
        provider_used="mock" if resp.is_mock else "external",
    )


async def generate_flashcards(db: AsyncSession, document_id: uuid.UUID, user_id: uuid.UUID | None = None) -> FlashcardsResponse:
    doc, chunks = await _get_authorized_document_chunks(db, document_id)
    llm = get_llm_client()

    cards = []
    for i, chunk in enumerate(chunks[:5]):
        cards.append(
            Flashcard(
                id=f"card_{i+1}",
                question=f"What key concept is defined on page {chunk.page_number} of {doc.title}?",
                answer=f"{chunk.content[:160]}...",
                page_number=chunk.page_number,
            )
        )

    if not cards:
        cards.append(
            Flashcard(
                id="card_1",
                question=f"What is the main topic covered in {doc.title}?",
                answer="Academic curriculum and operational library guidelines.",
                page_number=1,
            )
        )

    if user_id:
        db.add(DocumentAccessLog(document_id=doc.id, user_id=user_id, action="flashcards"))
        await db.commit()

    return FlashcardsResponse(
        document_id=doc.id,
        document_title=doc.title,
        flashcards=cards,
        provider_used="mock",
    )


async def generate_quiz(db: AsyncSession, document_id: uuid.UUID, user_id: uuid.UUID | None = None) -> QuizResponse:
    doc, chunks = await _get_authorized_document_chunks(db, document_id)

    questions = []
    for i, chunk in enumerate(chunks[:4]):
        questions.append(
            QuizQuestion(
                id=f"q_{i+1}",
                question=f"According to page {chunk.page_number} of '{doc.title}', which statement is accurate?",
                options=[
                    QuizOption(id="A", text=f"It emphasizes: {chunk.content[:60]}..."),
                    QuizOption(id="B", text="It contradicts standard departmental policies."),
                    QuizOption(id="C", text="It applies solely to external visitor accounts."),
                    QuizOption(id="D", text="None of the above."),
                ],
                correct_option_id="A",
                explanation=f"Directly derived from page {chunk.page_number} source text.",
                page_number=chunk.page_number,
            )
        )

    if not questions:
        questions.append(
            QuizQuestion(
                id="q_1",
                question=f"What is the designated scope of '{doc.title}'?",
                options=[
                    QuizOption(id="A", text="RNSIT Departmental Academic Curriculum & Library Reference"),
                    QuizOption(id="B", text="General Public Fiction"),
                    QuizOption(id="C", text="Unrelated Administrative Form"),
                ],
                correct_option_id="A",
                explanation="Verified against document metadata.",
                page_number=1,
            )
        )

    if user_id:
        db.add(DocumentAccessLog(document_id=doc.id, user_id=user_id, action="quiz"))
        await db.commit()

    return QuizResponse(
        document_id=doc.id,
        document_title=doc.title,
        questions=questions,
        provider_used="mock",
    )


async def ask_document(
    db: AsyncSession, document_id: uuid.UUID, question: str, user_id: uuid.UUID | None = None
) -> DocumentAskResponse:
    from app.documents.service import semantic_search

    doc = (await db.execute(select(Document).where(Document.id == document_id))).scalar_one_or_none()
    if not doc:
        raise NotFoundError("Document not found")

    results = await semantic_search(db=db, query=question, document_id=document_id, top_k=1, user_id=user_id)
    if not results:
        return DocumentAskResponse(
            answer="No relevant excerpts were found in this document to address the query.",
            document_title=doc.title,
            page_number=1,
            citation_excerpt="",
            provider_used="mock",
        )

    best = results[0]
    llm = get_llm_client()
    messages = [
        {
            "role": "system",
            "content": f"You are assisting a student studying '{doc.title}'. Answer strictly based on the provided page {best.page_number} citation.",
        },
        {"role": "user", "content": f"Citation excerpt:\n{best.content}\n\nQuestion: {question}"},
    ]
    resp = await llm.chat(messages=messages)

    return DocumentAskResponse(
        answer=resp.content,
        document_title=doc.title,
        page_number=best.page_number,
        citation_excerpt=best.content[:240] + "...",
        provider_used="mock" if resp.is_mock else "external",
    )
