"""Tests for Analytics Privacy & Learning Studio Grounded RAG (Phase 6)."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.agents.embedding_client import get_embedding_client
from app.auth.models import User, UserRole
from app.documents.models import DocType, Document, DocumentChunk, ProcessingStatus


@pytest.mark.asyncio
async def test_analytics_aggregated_privacy(client: AsyncClient, db_session):
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "lib.analytics@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Analytics Librarian",
        },
    )
    await db_session.execute(
        update(User)
        .where(User.email == "lib.analytics@rnsit.ac.in")
        .values(role=UserRole.LIBRARIAN)
    )
    await db_session.commit()

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "lib.analytics@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    res = await client.get("/api/v1/analytics/dashboard", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert "total_titles" in data
    assert "active_loans" in data
    # Ensure no individual student PII/history is exposed in dashboard analytics
    assert "students" not in data
    assert "user_id" not in data


@pytest.mark.asyncio
async def test_learning_studio_grounded_rag_and_permissions(client: AsyncClient, db_session):
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "stud.studio@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Studio Student",
        },
    )
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "stud.studio@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    emb = get_embedding_client()
    vec = (await emb.embed(["B-Trees maintain balanced height O(log n) for disk-based indexing."]))[0]

    auth_doc = Document(
        id=uuid.uuid4(),
        title="DBMS Unit 3 Notes",
        doc_type=DocType.LEARNING_MATERIAL,
        file_path="/tmp/dbms.pdf",
        mime_type="application/pdf",
        size_bytes=2048,
        is_authorized=True,
        processing_status=ProcessingStatus.COMPLETED,
    )
    unauth_doc = Document(
        id=uuid.uuid4(),
        title="Unapproved Draft Notes",
        doc_type=DocType.LEARNING_MATERIAL,
        file_path="/tmp/draft.pdf",
        mime_type="application/pdf",
        size_bytes=1024,
        is_authorized=False,
        processing_status=ProcessingStatus.PENDING,
    )
    chunk = DocumentChunk(
        document_id=auth_doc.id,
        chunk_index=0,
        page_number=4,
        content="B-Trees maintain balanced height O(log n) for disk-based indexing.",
        embedding=vec,
    )
    db_session.add_all([auth_doc, unauth_doc, chunk])
    await db_session.commit()

    # 1. Q&A on authorized document
    qa_res = await client.post(
        "/api/v1/studio/ask",
        headers=headers,
        json={"document_id": str(auth_doc.id), "question": "How do B-Trees work?"},
    )
    assert qa_res.status_code == 200
    assert "answer" in qa_res.json()

    # 2. Summary, Flashcards, Quiz on authorized document
    sum_res = await client.post(f"/api/v1/studio/summary/{auth_doc.id}", headers=headers)
    assert sum_res.status_code == 200

    fc_res = await client.post(
        f"/api/v1/studio/flashcards/{auth_doc.id}", headers=headers
    )
    assert fc_res.status_code == 200

    quiz_res = await client.post(f"/api/v1/studio/quiz/{auth_doc.id}", headers=headers)
    assert quiz_res.status_code == 200

    # 3. Unauthorized document must be rejected
    unauth_res = await client.post(
        f"/api/v1/studio/summary/{unauth_doc.id}", headers=headers
    )
    assert unauth_res.status_code in (403, 404)
