"""Tests for Collection Intelligence Agent (Phase 5)."""

from __future__ import annotations

import pytest

from app.agents.collection_intelligence_agent import (
    analyze_collection,
    run_scheduled_collection_analysis,
)
from app.catalogue import service as catalogue_service
from app.catalogue.schemas import BookCreate
from app.search.models import SearchEvent


@pytest.mark.asyncio
async def test_collection_intelligence_gap_and_metadata_classification(db_session):
    # 1. Book that exists in catalogue (via service so FTS search_vector is populated)
    await catalogue_service.create_book(
        db_session,
        BookCreate(
            title="Quantum Computing Basics",
            subject="Physics",
            description="Introductory quantum gates.",
            is_demo=True,
        ),
    )

    # 2. Unsuccessful search WITH matching book -> metadata_issue
    db_session.add(
        SearchEvent(
            query="quantum",
            results_count=0,
            source="catalogue",
            user_role="student",
        )
    )
    # 3. Unsuccessful search WITHOUT matching book -> collection_gap
    db_session.add(
        SearchEvent(
            query="rust programming",
            results_count=0,
            source="catalogue",
            user_role="student",
        )
    )
    await db_session.commit()

    report = await analyze_collection(db_session)
    assert report.total_searches_analyzed == 2
    assert report.zero_result_ratio == 1.0

    by_topic = {r.topic_or_title.lower(): r for r in report.recommendations}
    assert by_topic["rust programming"].recommendation_type == "collection_gap"
    assert by_topic["rust programming"].status == "pending"
    assert by_topic["rust programming"].evidence_json["search_count"] == 1
    assert by_topic["rust programming"].evidence_json["matching_books"] == 0

    assert by_topic["quantum"].recommendation_type == "metadata_issue"
    assert by_topic["quantum"].status == "pending"
    assert by_topic["quantum"].evidence_json["matching_books"] >= 1

    # Scheduled entry point works identically
    sched_report = await run_scheduled_collection_analysis(db_session)
    assert sched_report.total_searches_analyzed == 2
