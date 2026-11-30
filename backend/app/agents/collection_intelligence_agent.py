"""Collection Intelligence Agent: analyzes search queries to identify collection gaps and trends."""

from __future__ import annotations

import asyncio
from typing import Any

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalogue import service as catalogue_service
from app.search import service as search_service

COLLECTION_TIMEOUT_SECONDS = 15.0


class RecommendationItem(BaseModel):
    topic_or_title: str
    category: str
    recommendation_type: str = "collection_gap"
    evidence: str
    evidence_json: dict[str, Any] = {}
    recommended_action: str
    confidence_score: float
    status: str = "pending"


class CollectionIntelligenceReport(BaseModel):
    total_searches_analyzed: int
    zero_result_ratio: float
    recommendations: list[RecommendationItem]
    insights: list[str]


async def _analyze_collection_impl(db: AsyncSession) -> CollectionIntelligenceReport:
    analytics = await search_service.get_search_analytics(db=db)

    ratio = 0.0
    if analytics.total_searches > 0:
        ratio = round(analytics.zero_result_searches / analytics.total_searches, 2)

    recommendations: list[RecommendationItem] = []
    insights: list[str] = []

    for zero_item in analytics.top_zero_result_queries:
        matching_books, total_matches = await catalogue_service.list_books(
            db=db, query=zero_item.query, page_size=5
        )
        if total_matches == 0:
            rec_type = "collection_gap"
            category = "Collection Acquisition / Subject Expansion"
            action = f"Acquire copies or syllabus references for '{zero_item.query.title()}'."
        else:
            rec_type = "metadata_issue"
            category = "Catalogue Metadata / Search Quality"
            action = (
                f"Review subject tags and keywords for {total_matches} existing title(s) "
                f"matching '{zero_item.query.title()}'."
            )

        confidence = round(min(0.95, 0.55 + (zero_item.count * 0.1)), 2)
        recommendations.append(
            RecommendationItem(
                topic_or_title=zero_item.query.title(),
                category=category,
                recommendation_type=rec_type,
                evidence=(
                    f"{zero_item.count} unfulfilled student searches "
                    f"({total_matches} catalogue matches)."
                ),
                evidence_json={
                    "search_count": zero_item.count,
                    "matching_books": len(matching_books),
                    "avg_relevance": 0.0 if total_matches == 0 else 0.35,
                },
                recommended_action=action,
                confidence_score=confidence,
                status="pending",
            )
        )

    for succ_item in analytics.top_successful_queries[:3]:
        insights.append(
            f"High student interest in '{succ_item.query.title()}' "
            f"({succ_item.count} searches). Verify shelf copy counts."
        )

    return CollectionIntelligenceReport(
        total_searches_analyzed=analytics.total_searches,
        zero_result_ratio=ratio,
        recommendations=recommendations,
        insights=insights,
    )


async def analyze_collection(db: AsyncSession) -> CollectionIntelligenceReport:
    """Analyze aggregated searches to distinguish metadata problems vs actual gaps."""
    try:
        return await asyncio.wait_for(
            _analyze_collection_impl(db=db),
            timeout=COLLECTION_TIMEOUT_SECONDS,
        )
    except TimeoutError:
        return CollectionIntelligenceReport(
            total_searches_analyzed=0,
            zero_result_ratio=0.0,
            recommendations=[],
            insights=["Collection analysis timed out."],
        )


async def run_scheduled_collection_analysis(db: AsyncSession) -> CollectionIntelligenceReport:
    """Entry point for background job `analytics_aggregation`."""
    return await analyze_collection(db=db)
