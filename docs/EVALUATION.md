# AI Evaluation Methodology

## 1. Grounding & Hallucination Prevention
- **Smart Search Agent:** Evaluated against `LocalCatalogueReader`; all returned `book.id` values must exist in PostgreSQL `books`.
- **Library Assistance Agent:** Evaluated with authorized vs. unauthorized policy documents; unauthorized or missing evidence must return `SAFE_FALLBACK_MESSAGE`.
- **Prompt Injection:** Tested with instruction-override payloads (`ignore previous instructions...`) to verify sanitization and safe fallback.

## 2. Automated Test Coverage
All AI agents, mock providers, and Learning Studio endpoints are covered by automated pytest suites:
- `tests/test_ai_and_studio.py`
- `tests/test_assistance_agent.py`
- `tests/test_operations_agent.py`
- `tests/test_collection_intelligence_agent.py`
- `tests/test_analytics_and_studio.py`
