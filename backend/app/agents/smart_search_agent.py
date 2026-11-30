"""Smart Search Agent: natural-language book discovery grounded in actual catalogue records."""

from __future__ import annotations

import asyncio
import json

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm_client import get_llm_client
from app.agents.tool_registry import registry
from app.catalogue import service as catalogue_service
from app.catalogue.schemas import BookResponse

MAX_TOOL_CALLS = 3
SEARCH_TIMEOUT_SECONDS = 10.0


class SmartSearchResult(BaseModel):
    answer: str
    explanation: str = ""
    books: list[BookResponse] = []
    is_grounded: bool = True
    provider_used: str = "mock"
    tool_calls_used: int = 0


# Register catalogue search tools
@registry.register(
    name="search_catalogue",
    description="Search library catalogue books by title, subject, or keyword.",
    parameters={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Search term or subject keyword"},
            "subject": {"type": "string", "description": "Optional subject category"},
        },
        "required": ["query"],
    },
    allowed_roles=["student", "librarian", "admin"],
)
async def tool_search_catalogue(query: str, subject: str | None = None, db: AsyncSession = None):
    books, _total = await catalogue_service.list_books(
        db=db, query=query, subject=subject, page_size=5
    )
    return [
        {
            "id": str(b.id),
            "title": b.title,
            "subject": b.subject,
            "available_copies": sum(1 for c in (b.copies or []) if c.status.value == "available"),
            "total_copies": len(b.copies or []),
        }
        for b in books
    ]


async def _run_bounded_search(
    db: AsyncSession, query: str, user_role: str
) -> SmartSearchResult:
    llm = get_llm_client()
    tools = registry.get_definitions_for_role(user_role)

    messages: list[dict[str, str]] = [
        {
            "role": "system",
            "content": (
                "You are the Open Library Studio Smart Search Agent for RNSIT. "
                "Always use the `search_catalogue` tool to verify book records and availability. "
                "NEVER fabricate, invent, or hallucinate books, authors, or availability counts "
                "that are not returned by the tool."
            ),
        },
        {"role": "user", "content": query},
    ]

    matched_books_by_id: dict[str, BookResponse] = {}
    tool_calls_used = 0
    provider_used = "mock"

    for _ in range(MAX_TOOL_CALLS):
        response = await llm.chat(messages=messages, tools=tools)
        provider_used = "mock" if response.is_mock else "external"

        if not response.tool_calls:
            break

        for tc in response.tool_calls:
            if tool_calls_used >= MAX_TOOL_CALLS:
                break
            tool_calls_used += 1
            if tc.name == "search_catalogue":
                await registry.execute(
                    tc.name, tc.arguments, user_role=user_role, db=db
                )
                books, _ = await catalogue_service.list_books(
                    db=db,
                    query=tc.arguments.get("query"),
                    subject=tc.arguments.get("subject"),
                    page_size=5,
                )
                for b in books:
                    matched_books_by_id[str(b.id)] = BookResponse.from_book(b)
                messages.append(
                    {
                        "role": "assistant",
                        "content": f"Tool {tc.name} returned {len(books)} verified book(s).",
                    }
                )
                messages.append(
                    {
                        "role": "user",
                        "content": json.dumps(
                            [{"id": str(b.id), "title": b.title, "subject": b.subject} for b in books]
                        ),
                    }
                )
        # In mock mode, one tool-call round is sufficient
        if response.is_mock:
            break

    if not matched_books_by_id:
        books, _ = await catalogue_service.list_books(db=db, query=query, page_size=5)
        for b in books:
            matched_books_by_id[str(b.id)] = BookResponse.from_book(b)

    matched_books = list(matched_books_by_id.values())
    if matched_books:
        answer = (
            f"Found {len(matched_books)} verified title(s) in the RNSIT catalogue matching '{query}'."
        )
        explanation = (
            f"Matched {len(matched_books)} catalogue record(s) via full-text and subject search "
            f"for '{query}'."
        )
    else:
        answer = f"No physical titles matching '{query}' were found in the library catalogue."
        explanation = f"No verified records in the local catalogue matched '{query}'."

    return SmartSearchResult(
        answer=answer,
        explanation=explanation,
        books=matched_books,
        is_grounded=True,
        provider_used=provider_used,
        tool_calls_used=tool_calls_used,
    )


async def run_smart_search(
    db: AsyncSession, query: str, user_role: str = "student"
) -> SmartSearchResult:
    """Execute Smart Search using a bounded tool-calling loop with a 10s timeout."""
    try:
        return await asyncio.wait_for(
            _run_bounded_search(db=db, query=query, user_role=user_role),
            timeout=SEARCH_TIMEOUT_SECONDS,
        )
    except TimeoutError:
        books, _ = await catalogue_service.list_books(db=db, query=query, page_size=5)
        matched = [BookResponse.from_book(b) for b in books]
        return SmartSearchResult(
            answer=f"Search timed out; showing {len(matched)} direct catalogue match(es).",
            explanation="Fallback to direct catalogue search after 10s agent timeout.",
            books=matched,
            is_grounded=True,
            provider_used="fallback",
            tool_calls_used=0,
        )
