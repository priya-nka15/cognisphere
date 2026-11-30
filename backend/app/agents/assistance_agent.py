"""Library Assistance Agent: Q&A on library policies and FAQs grounded in approved documents."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm_client import get_llm_client
from app.documents import service as doc_service


class Citation(BaseModel):
    document_title: str
    page_number: int
    excerpt: str


class AssistanceResponse(BaseModel):
    answer: str
    citations: list[Citation] = []
    has_sufficient_evidence: bool = True
    provider_used: str = "mock"


async def ask_library_assistance(
    db: AsyncSession, question: str, user_id: Any = None
) -> AssistanceResponse:
    """Answer user policy questions using semantic search over authorized documents."""
    # Retrieve top-3 chunks from authorized policy/FAQ documents
    chunks = await doc_service.semantic_search(
        db=db, query=question, doc_type="policy", top_k=3, user_id=user_id
    )

    if not chunks:
        # Fallback search across any authorized doc
        chunks = await doc_service.semantic_search(
            db=db, query=question, top_k=3, user_id=user_id
        )

    citations = [
        Citation(
            document_title=c.document_title,
            page_number=c.page_number,
            excerpt=c.content[:200] + "...",
        )
        for c in chunks
    ]

    llm = get_llm_client()

    context_str = "\n\n".join(
        [f"[Doc: {c.document_title}, Page {c.page_number}]: {c.content}" for c in chunks]
    )

    messages = [
        {
            "role": "system",
            "content": (
                "You are the Library Assistance Agent for RNSIT. "
                "Answer questions strictly using the provided document excerpts. "
                "Always cite the document name and page number. "
                "If the excerpts do not contain sufficient evidence, explicitly state: 'The approved library documents do not contain sufficient information to answer this question.'"
            ),
        },
        {
            "role": "user",
            "content": f"Context:\n{context_str}\n\nQuestion: {question}",
        },
    ]

    resp = await llm.chat(messages=messages)

    has_evidence = len(chunks) > 0 and "insufficient" not in resp.content.lower()

    return AssistanceResponse(
        answer=resp.content,
        citations=citations,
        has_sufficient_evidence=has_evidence,
        provider_used="mock" if resp.is_mock else "external",
    )
