"""Tests for Authentication & Security (Phase 2)."""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_register_and_login_flow(client: AsyncClient):
    # 1. Register new user
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "student.test@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Test Student",
        },
    )
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert reg_data["email"] == "student.test@rnsit.ac.in"
    assert reg_data["role"] == "student"

    # 2. Login
    login_res = await client.post(
        "/api/v1/auth/login",
        json={
            "email": "student.test@rnsit.ac.in",
            "password": "StrongPassword@123",
        },
    )
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert "access_token" in login_data
    assert login_data["token_type"] == "bearer"
    access_token = login_data["access_token"]

    # 3. Access /auth/me
    me_res = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "student.test@rnsit.ac.in"


@pytest.mark.asyncio
async def test_invalid_login_credentials(client: AsyncClient):
    res = await client.post(
        "/api/v1/auth/login",
        json={"email": "nonexistent@rnsit.ac.in", "password": "WrongPassword@123"},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_login_lockout_after_5_failed_attempts(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "lockout@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Lockout User",
        },
    )
    for _ in range(5):
        res = await client.post(
            "/api/v1/auth/login",
            json={"email": "lockout@rnsit.ac.in", "password": "WrongPassword!"},
        )
        assert res.status_code in (401, 423)

    # 6th attempt even with correct password should be locked out
    res = await client.post(
        "/api/v1/auth/login",
        json={"email": "lockout@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    assert res.status_code in (401, 403, 423)


@pytest.mark.asyncio
async def test_refresh_token_rotation_and_reuse_detection(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "refresh@rnsit.ac.in",
            "password": "StrongPassword@123",
            "name": "Refresh User",
        },
    )
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "refresh@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    assert login_res.status_code == 200
    old_refresh = login_res.cookies.get("refresh_token")
    assert old_refresh is not None

    # First refresh succeeds and rotates token
    ref1 = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": old_refresh})
    assert ref1.status_code == 200
    assert "access_token" in ref1.json()
    new_refresh = ref1.cookies.get("refresh_token")
    assert new_refresh is not None
    assert new_refresh != old_refresh

    # Reusing the old refresh token must fail (reuse detection)
    reuse_res = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": old_refresh})
    assert reuse_res.status_code == 401


@pytest.mark.asyncio
async def test_rbac_and_student_isolation(client: AsyncClient):
    # Register two students
    s1 = await client.post(
        "/api/v1/auth/register",
        json={"email": "s1@rnsit.ac.in", "password": "StrongPassword@123", "name": "Student 1"},
    )
    s2 = await client.post(
        "/api/v1/auth/register",
        json={"email": "s2@rnsit.ac.in", "password": "StrongPassword@123", "name": "Student 2"},
    )
    assert s1.status_code == 201
    assert s2.status_code == 201

    s2_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "s2@rnsit.ac.in", "password": "StrongPassword@123"},
    )
    s2_headers = {"Authorization": f"Bearer {s2_login.json()['access_token']}"}

    # Student cannot access admin-only endpoints
    users_res = await client.get("/api/v1/users", headers=s2_headers)
    assert users_res.status_code == 403

    audit_res = await client.get("/api/v1/audit/logs", headers=s2_headers)
    assert audit_res.status_code == 403

    # Student cannot access librarian circulation desk
    desk_res = await client.get("/api/v1/circulation/desk", headers=s2_headers)
    assert desk_res.status_code == 403

    # Student can only access their own loans
    my_loans_res = await client.get("/api/v1/circulation/my-loans", headers=s2_headers)
    assert my_loans_res.status_code == 200
    assert my_loans_res.json() == []
