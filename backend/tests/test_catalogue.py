"""Tests for Catalogue Management & Providers (Phase 3)."""

import pytest
from httpx import AsyncClient

from app.catalogue.providers.koha import KohaCatalogueReader
from app.core.exceptions import NotConfiguredError


@pytest.mark.asyncio
async def test_koha_stub_raises_not_configured():
    reader = KohaCatalogueReader()
    with pytest.raises(NotConfiguredError) as exc_info:
        await reader.search_books(db=None)
    assert "Koha integration is not configured" in str(exc_info.value.detail)


@pytest.mark.asyncio
async def test_create_book_and_copies(client: AsyncClient, db_session):
    from sqlalchemy import update

    from app.auth.models import User, UserRole

    # Register & promote to librarian
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "librarian.cat@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Librarian User",
        },
    )
    await db_session.execute(
        update(User)
        .where(User.email == "librarian.cat@rnsit.ac.in")
        .values(role=UserRole.LIBRARIAN)
    )
    await db_session.commit()
    # Login
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "librarian.cat@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Create book
    book_res = await client.post(
        "/api/v1/catalogue/books",
        headers=headers,
        json={
            "title": "Computer Networks",
            "isbn": "978-0136681557",
            "subject": "Networks",
            "author_names": ["Andrew Tanenbaum"],
            "description": "Fundamental networking principles.",
        },
    )
    assert book_res.status_code == 201
    book_data = book_res.json()
    assert book_data["title"] == "Computer Networks"
    book_id = book_data["id"]

    # Add copies
    copies_res = await client.post(
        f"/api/v1/catalogue/books/{book_id}/copies",
        headers=headers,
        json=[
            {"copy_number": 1, "location": "Stack NET-1", "status": "available"},
            {"copy_number": 2, "location": "Stack NET-1", "status": "available"},
        ],
    )
    assert copies_res.status_code == 201
    assert len(copies_res.json()) == 2

    # Verify in list
    list_res = await client.get("/api/v1/catalogue/books", headers=headers)
    assert list_res.status_code == 200
    books = list_res.json()["books"]
    assert any(b["id"] == book_id for b in books)
