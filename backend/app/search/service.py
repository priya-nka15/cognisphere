"""Search event logging and privacy-preserving aggregated analytics service."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.search.models import SearchEvent
from app.search.schemas import SearchAnalyticsResponse, TopSearchTerm


async def record_search(
    db: AsyncSession,
    query: str,
    results_count: int,
    filters: dict | None = None,
    source: str = "catalogue",
    user_role: str | None = None,
) -> SearchEvent:
    """Record an anonymized search query event."""
    event = SearchEvent(
        query=query.strip().lower(),
        results_count=results_count,
        filters=filters,
        source=source,
        user_role=user_role,
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)
    return event


async def get_search_analytics(db: AsyncSession) -> SearchAnalyticsResponse:
    """Get aggregated search analytics (no student search history exposed)."""
    # Total count
    total = (await db.execute(select(func.count(SearchEvent.id)))).scalar() or 0

    # Zero result count
    zero_results = (
        await db.execute(
            select(func.count(SearchEvent.id)).where(SearchEvent.results_count == 0)
        )
    ).scalar() or 0

    # Top successful queries
    top_successful_stmt = (
        select(
            SearchEvent.query,
            func.count(SearchEvent.id).label("cnt"),
            func.avg(SearchEvent.results_count).label("avg_res"),
        )
        .where(SearchEvent.results_count > 0)
        .group_by(SearchEvent.query)
        .order_by(func.count(SearchEvent.id).desc())
        .limit(10)
    )
    top_successful = (await db.execute(top_successful_stmt)).all()

    # Top zero-result queries (gaps in collection or search mismatch)
    top_zero_stmt = (
        select(
            SearchEvent.query,
            func.count(SearchEvent.id).label("cnt"),
            func.avg(SearchEvent.results_count).label("avg_res"),
        )
        .where(SearchEvent.results_count == 0)
        .group_by(SearchEvent.query)
        .order_by(func.count(SearchEvent.id).desc())
        .limit(10)
    )
    top_zero = (await db.execute(top_zero_stmt)).all()

    return SearchAnalyticsResponse(
        total_searches=total,
        zero_result_searches=zero_results,
        top_successful_queries=[
            TopSearchTerm(query=row[0], count=row[1], avg_results=float(row[2]))
            for row in top_successful
        ],
        top_zero_result_queries=[
            TopSearchTerm(query=row[0], count=row[1], avg_results=float(row[2]))
            for row in top_zero
        ],
    )
