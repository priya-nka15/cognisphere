"""Agents API router exposing endpoints for all 4 specialized AI Library Agents."""

from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents import assistance_agent, collection_intelligence_agent, operations_agent, smart_search_agent
from app.agents.llm_client import get_llm_client
from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.core.database import get_db

router = APIRouter(prefix="/api/v1/agents", tags=["agents"])


class SmartSearchRequest(BaseModel):
    query: str


class AssistanceRequest(BaseModel):
    question: str


@router.post("/smart-search", response_model=smart_search_agent.SmartSearchResult)
async def smart_search_endpoint(
    payload: SmartSearchRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Smart Search Agent: natural language book search with verified catalogue grounding."""
    return await smart_search_agent.run_smart_search(db=db, query=payload.query, user_role=current_user.role)


@router.post("/assistance", response_model=assistance_agent.AssistanceResponse)
async def library_assistance_endpoint(
    payload: AssistanceRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Library Assistance Agent: policy and FAQ Q&A with document citations."""
    return await assistance_agent.ask_library_assistance(db=db, question=payload.question, user_id=current_user.id)


@router.post("/operations", response_model=operations_agent.OperationsSummary)
async def operations_agent_endpoint(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("librarian", "admin")),
):
    """Library Operations Agent: prepares overdue summaries and draft reminders for human approval."""
    return await operations_agent.prepare_overdue_actions(db=db)


@router.get("/collection-intelligence", response_model=collection_intelligence_agent.CollectionIntelligenceReport)
async def collection_intelligence_endpoint(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_role("librarian", "admin")),
):
    """Collection Intelligence Agent: gap analysis and recommendations from aggregated trends."""
    return await collection_intelligence_agent.analyze_collection(db=db)


@router.get("/status")
async def get_agent_status():
    """Get connectivity status of configured AI provider."""
    llm = get_llm_client()
    status_info = await llm.health_check()
    return status_info
