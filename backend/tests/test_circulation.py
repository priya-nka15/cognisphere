"""Tests for Circulation Desk & Borrowing Limits (Phase 3)."""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_circulation_issue_and_return_cycle(client: AsyncClient, db_session):
    from sqlalchemy import update

    from app.auth.models import User, UserRole

    # Setup users
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "student.circ@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Circ Student",
        },
    )
    student_id = reg_res.json()["id"]
    await db_session.execute(
        update(User)
        .where(User.email == "student.circ@rnsit.ac.in")
        .values(role=UserRole.LIBRARIAN)
    )
    await db_session.commit()
    stud_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "student.circ@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    stud_token = stud_login.json()["access_token"]
    stud_headers = {"Authorization": f"Bearer {stud_token}"}

    # Create a book with 1 copy
    book_res = await client.post(
        "/api/v1/catalogue/books",
        headers=stud_headers,
        json={
            "title": "Database Systems",
            "isbn": "978-0078022159",
            "subject": "Databases",
            "author_names": ["Silberschatz"],
        },
    )
    book_id = book_res.json()["id"]

    copies_res = await client.post(
        f"/api/v1/catalogue/books/{book_id}/copies",
        headers=stud_headers,
        json=[{"copy_number": 1, "location": "Stack DB-1", "status": "available"}],
    )
    copy_id = copies_res.json()[0]["id"]

    # Issue book
    issue_res = await client.post(
        "/api/v1/circulation/issue",
        headers=stud_headers,
        json={"user_id": student_id, "copy_id": copy_id, "duration_days": 14},
    )
    assert issue_res.status_code == 201
    record_id = issue_res.json()["id"]

    # Check student active loans
    my_loans = await client.get("/api/v1/circulation/my-loans", headers=stud_headers)
    assert my_loans.status_code == 200
    assert len(my_loans.json()) == 1
    assert my_loans.json()[0]["id"] == record_id

    # Renew loan
    renew_res = await client.post(
        "/api/v1/circulation/renew",
        headers=stud_headers,
        json={"record_id": record_id, "duration_days": 14},
    )
    assert renew_res.status_code == 200
    assert renew_res.json()["renewal_count"] == 1

    # Return book
    return_res = await client.post(
        "/api/v1/circulation/return",
        headers=stud_headers,
        json={"copy_id": copy_id},
    )
    assert return_res.status_code == 200
    assert return_res.json()["status"] == "returned"

    # Verify no active loans remaining
    active_loans = await client.get(
        "/api/v1/circulation/my-loans?active_only=true", headers=stud_headers
    )
    assert active_loans.status_code == 200
    assert len(active_loans.json()) == 0
