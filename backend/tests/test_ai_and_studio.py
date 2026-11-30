"""Tests for AI Foundations, Unified Documents, Agents, Analytics & Learning Studio (Phases 4-6)."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.agents.embedding_client import MockEmbeddings
from app.agents.llm_client import MockLLMClient
from app.auth.models import User, UserRole


@pytest.mark.asyncio
async def test_mock_ai_providers():
    llm = MockLLMClient()
    res = await llm.chat(messages=[{"role": "user", "content": "Hello"}])
    assert res.content

    emb = MockEmbeddings()
    vecs = await emb.embed(["library policy"])
    assert len(vecs) == 1
    assert len(vecs[0]) == 384


@pytest.mark.asyncio
async def test_documents_agents_analytics_and_studio_flow(client: AsyncClient, db_session):
    # 1. Register & promote librarian
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "lib.ai@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "AI Librarian",
        },
    )
    await db_session.execute(
        update(User).where(User.email == "lib.ai@rnsit.ac.in").values(role=UserRole.LIBRARIAN)
    )
    await db_session.commit()

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "lib.ai@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # 2. Seed a book so Smart Search Agent has real data
    await client.post(
        "/api/v1/catalogue/books",
        headers=headers,
        json={
            "title": "Introduction to Algorithms",
            "isbn": "978-0262033848",
            "subject": "Algorithms",
            "author_names": ["Thomas H. Cormen"],
            "description": "Comprehensive textbook on algorithms and data structures.",
        },
    )

    # 3. Smart Search Agent
    search_res = await client.post(
        "/api/v1/agents/smart-search",
        headers=headers,
        json={"query": "algorithms"},
    )
    assert search_res.status_code == 200
    search_data = search_res.json()
    assert "books" in search_data
    assert len(search_data["books"]) >= 1

    # 4. Library Assistance Agent (safe fallback when no policy docs exist)
    assist_res = await client.post(
        "/api/v1/agents/assistance",
        headers=headers,
        json={"question": "What are the library hours?"},
    )
    assert assist_res.status_code == 200
    assert "answer" in assist_res.json()

    # 5. Library Operations Agent
    ops_res = await client.post("/api/v1/agents/operations", headers=headers)
    assert ops_res.status_code == 200
    assert "total_overdue" in ops_res.json()

    # 6. Collection Intelligence Agent
    ci_res = await client.get("/api/v1/agents/collection-intelligence", headers=headers)
    assert ci_res.status_code == 200
    assert "recommendations" in ci_res.json()

    # 7. Analytics Dashboard (aggregated, no individual student history)
    analytics_res = await client.get("/api/v1/analytics/dashboard", headers=headers)
    assert analytics_res.status_code == 200
    assert "total_titles" in analytics_res.json()

    # 8. Reject non-PDF upload
    bad_upload = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        data={"title": "Bad File", "doc_type": "policy"},
        files={"file": ("notes.txt", b"plain text", "text/plain")},
    )
    assert bad_upload.status_code in (400, 422)
