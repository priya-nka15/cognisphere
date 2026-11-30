# Open Library Studio — Architecture

## 1. System Overview
Open Library Studio is a modular monolith built for RNS Institute of Technology (RNSIT). It combines core library management (catalogue, circulation, RBAC, audit logging) with bounded, permission-aware AI agents and a Learning Studio.

## 2. Modular Monolith Structure
- `app/auth/` — Argon2id password hashing, JWT access tokens (15m), rotating refresh tokens (7d) with family reuse detection, 5-attempt lockout, RBAC (`student`, `librarian`, `admin`).
- `app/catalogue/` — `CatalogueReader` / `CatalogueWriter` abstractions with `LocalCatalogueProvider` (PostgreSQL GIN FTS) and honest `KohaCatalogueProvider` stub (`NotConfiguredError`).
- `app/circulation/` — Transactional issue/return/renew with `SELECT ... FOR UPDATE` row locking and partial unique index on active borrows.
- `app/documents/` — Unified `documents` and `document_chunks` tables for both library policies and learning materials, with explicit `is_authorized` + `authorized_by_id` gating.
- `app/agents/` — `LLMClient` / `EmbeddingClient` abstractions (`MockLLMClient` / `MockEmbeddings` by default), `ToolRegistry` with role-based permissions, and 4 bounded agents:
  1. `smart_search_agent.py` (max 3 tool calls, 10s timeout)
  2. `assistance_agent.py` (RAG over authorized policy docs, 8s timeout)
  3. `operations_agent.py` (librarian-only, `requires_approval=True`, audited, 8s timeout)
  4. `collection_intelligence_agent.py` (`collection_gap` vs `metadata_issue`, 15s timeout)
- `app/analytics/` — Aggregated library & search metrics (no individual student history).
- `app/studio/` — Grounded Q&A, summaries, flashcards, and quizzes over authorized learning materials.
- `app/audit/` — Immutable `audit_logs` table for sensitive actions and agent tool invocations.

## 3. Feature Status Classification
| Feature | Status | Notes |
|---|---|---|
| Auth, JWT, Refresh Rotation, Lockout, RBAC | Implemented & Tested | `tests/test_auth.py` |
| Local Catalogue & Circulation (`FOR UPDATE`) | Implemented & Tested | `tests/test_catalogue.py`, `tests/test_circulation.py` |
| Koha ILS Integration | Not Configured | Honest stub raising `NotConfiguredError` |
| Mock AI Providers (`MockLLMClient`, `MockEmbeddings`) | Implemented & Tested | Default when no external API key is set |
| Smart Search, Assistance, Operations, Collection Agents | Implemented & Tested | `tests/test_ai_and_studio.py`, `tests/test_assistance_agent.py`, `tests/test_operations_agent.py`, `tests/test_collection_intelligence_agent.py` |
| Analytics & Learning Studio | Implemented & Tested | `tests/test_analytics_and_studio.py` |
