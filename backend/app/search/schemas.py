"""Search events schemas."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class SearchEventCreate(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    results_count: int = Field(0, ge=0)
    filters: dict | None = None
    source: str = "catalogue"


class SearchEventResponse(BaseModel):
    id: uuid.UUID
    query: str
    results_count: int
    filters: dict | None = None
    source: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TopSearchTerm(BaseModel):
    query: str
    count: int
    avg_results: float


class SearchAnalyticsResponse(BaseModel):
    total_searches: int
    zero_result_searches: int
    top_successful_queries: list[TopSearchTerm]
    top_zero_result_queries: list[TopSearchTerm]
