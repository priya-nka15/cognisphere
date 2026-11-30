# Architecture Decision Records (ADRs)

1. **ADR-001:** Modular Monolith over Microservices — simplifies single-machine deployment and transactional integrity.
2. **ADR-002:** PostgreSQL 16 + `pgvector` + GIN FTS — single database for relational, full-text, and vector search.
3. **ADR-003:** SQLAlchemy 2.x Async + `asyncpg` — non-blocking DB I/O with explicit `values_callable` for Postgres enums.
4. **ADR-004:** Argon2id (`pwdlib`) + Short-Lived JWT (15m) + Rotating Refresh Tokens (7d) with family reuse detection.
5. **ADR-005:** Service-Layer RBAC + Resource Ownership — never rely on frontend UI hiding for authorization.
6. **ADR-006:** Circulation Concurrency via `SELECT ... FOR UPDATE` + Partial Unique Index on active borrows.
7. **ADR-007:** Provider Abstraction (`CatalogueReader/Writer`) with honest `KohaCatalogueProvider` stub raising `NotConfiguredError`.
8. **ADR-008:** Optional AI via `MockLLMClient` and `MockEmbeddings` by default — zero external API keys required.
9. **ADR-009:** Unified `documents` Table with explicit `is_authorized` + `authorized_by_id` gating before RAG/Studio use.
10. **ADR-010:** Bounded Tool-Calling Loops (max 2–3 iterations, 8–15s timeouts) to guarantee termination.
11. **ADR-011:** Prompt Injection Mitigation via untrusted-text sanitization and strict system-prompt boundaries.
12. **ADR-012:** Human-in-the-Loop Operations Agent (`requires_approval=True`, `status="draft"`, full `audit_logs` trail).
13. **ADR-013:** Privacy-Preserving Aggregated Analytics — no individual student search history exposed.
