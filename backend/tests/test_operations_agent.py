"""Tests for Library Operations Agent (Phase 5)."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.audit.models import AuditLog
from app.auth.models import User, UserRole


@pytest.mark.asyncio
async def test_operations_agent_librarian_allowed_and_audited(client: AsyncClient, db_session):
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "ops.lib@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Ops Librarian",
        },
    )
    await db_session.execute(
        update(User).where(User.email == "ops.lib@rnsit.ac.in").values(role=UserRole.LIBRARIAN)
    )
    await db_session.commit()

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "ops.lib@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    res = await client.post("/api/v1/agents/operations", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["requires_approval"] is True
    assert "total_overdue" in data

    # Verify audit log entry was created
    logs = (
        await db_session.execute(
            select(AuditLog).where(AuditLog.action == "agent_tool_invocation")
        )
    ).scalars().all()
    assert len(logs) >= 1


@pytest.mark.asyncio
async def test_operations_agent_student_forbidden(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "ops.stud@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Ops Student",
        },
    )
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "ops.stud@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    res = await client.post("/api/v1/agents/operations", headers=headers)
    assert res.status_code == 403
