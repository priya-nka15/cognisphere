"""Collection Intelligence Agent: analyzes search queries to identify collection gaps and trends."""

from __future__ import annotations

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.search import service as search_service


class RecommendationItem(BaseModel):
    topic_or_title: str
    category: str
    evidence: str
    recommended_action: str
    confidence_score: float


class CollectionIntelligenceReport(BaseModel):
    total_searches_analyzed: int
    zero_result_ratio: float
    recommendations: list[RecommendationItem]
    insights: list[str]


async def analyze_collection(db: AsyncSession) -> CollectionIntelligenceReport:
    """Analyze aggregated searches to distinguish metadata problems vs actual gaps."""
    analytics = await search_service.get_search_analytics(db=db)

    ratio = 0.0
    if analytics.total_searches > 0:
        ratio = round(analytics.zero_result_searches / analytics.total_searches, 2)

    recommendations = []
    insights = []

    for zero_item in analytics.top_zero_result_queries:
        recommendations.append(
            RecommendationItem(
                topic_or_title=zero_item.query.title(),
                category="Collection Acquisition / Subject Expansion",
                evidence=f"{zero_item.count} unfulfilled student searches with 0 results in catalogue.",
                recommended_action=f"Acquire copies or syllabus references for '{zero_item.query.title()}'.",
                confidence_score=0.88 if zero_item.count > 2 else 0.65,
            )
        )

    for succ_item in analytics.top_successful_queries[:3]:
        insights.append(
            f"High student interest in '{succ_item.query.title()}' ({succ_item.count} searches). Verify shelf copy counts."
        )

    return CollectionIntelligenceReport(
        total_searches_analyzed=analytics.total_searches,
        zero_result_ratio=ratio,
        recommendations=recommendations,
        insights=insights,
    )
