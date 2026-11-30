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
            "full_name": "Test Student",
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
