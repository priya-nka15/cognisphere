# ADR 001: Modular Monolith Architecture

## Status
Accepted

## Context
The project team evaluated whether to structure Open Library Studio as a microservices architecture or a modular monolith for the V Semester CSE capstone at RNSIT.

## Decision
We chose a **Modular Monolith** architecture:
- Single FastAPI backend service with strict internal module boundaries (`auth`, `catalogue`, `circulation`, `agents`, `documents`, `studio`, `analytics`, `jobs`).
- Single shared PostgreSQL database with `pgvector` extension (and local SQLite fallback for dev/testing).
- Single React SPA frontend.

## Consequences
- **Positive**: Eliminates network latency, distributed transactions, service discovery, and complex orchestration overhead.
- **Positive**: Extremely straightforward to run, test, and demonstrate during academic reviews.
- **Positive**: Enables database row-level locking (`with_for_update()`) across circulation and copy management without distributed two-phase commit protocols.
