"""Smart Search Agent: natural-language book discovery grounded in actual catalogue records."""

from __future__ import annotations

import json
from typing import Any
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm_client import get_llm_client
from app.agents.tool_registry import registry
from app.catalogue import service as catalogue_service
from app.catalogue.schemas import BookResponse


class SmartSearchResult(BaseModel):
    answer: str
    books: list[BookResponse] = []
    is_grounded: bool = True
    provider_used: str = "mock"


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
    books, total = await catalogue_service.list_books(db=db, query=query, subject=subject, page_size=5)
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


async def run_smart_search(
    db: AsyncSession, query: str, user_role: str = "student"
) -> SmartSearchResult:
    """Execute Smart Search using tool-calling loop grounded strictly in real records."""
    llm = get_llm_client()
    tools = registry.get_definitions_for_role(user_role)

    messages = [
        {
            "role": "system",
            "content": (
                "You are the Open Library Studio Smart Search Agent for RNSIT. "
                "Always use the `search_catalogue` tool to verify book records and availability. "
                "NEVER fabricate, invent, or hallucinate books, authors, or availability counts that are not returned by the tool."
            ),
        },
        {"role": "user", "content": query},
    ]

    response = await llm.chat(messages=messages, tools=tools)

    matched_books: list[BookResponse] = []

    # If the LLM requested a tool call (or in Mock mode)
    if response.tool_calls:
        for tc in response.tool_calls:
            if tc.name == "search_catalogue":
                tool_args = tc.arguments
                books, _ = await catalogue_service.list_books(
                    db=db, query=tool_args.get("query"), subject=tool_args.get("subject"), page_size=5
                )
                matched_books = [BookResponse.from_book(b) for b in books]

        if matched_books:
            summary = (
                f"Found {len(matched_books)} verified title(s) in the RNSIT catalogue matching '{query}'."
            )
        else:
            summary = f"No physical titles matching '{query}' were found in the library catalogue."

        return SmartSearchResult(
            answer=summary,
            books=matched_books,
            is_grounded=True,
            provider_used="mock" if response.is_mock else "external",
        )

    # Fallback to direct local catalogue query
    books, _ = await catalogue_service.list_books(db=db, query=query, page_size=5)
    matched_books = [BookResponse.from_book(b) for b in books]

    return SmartSearchResult(
        answer=response.content or f"Catalogue search results for: '{query}'",
        books=matched_books,
        is_grounded=True,
        provider_used="mock" if response.is_mock else "external",
    )
