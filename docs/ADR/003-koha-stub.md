# ADR 003: Koha ILS Integration Stubbing Strategy

## Status
Accepted

## Context
The institution's active library management system (ILS) and its API availability are currently unverified. Koha is not confirmed.

## Decision
Implement a `CatalogueReader` / `CatalogueWriter` provider abstraction:
- `LocalCatalogueProvider` handles all day-to-day operations using PostgreSQL/SQLite.
- `KohaCatalogueProvider` is explicitly stubbed and raises `NotConfiguredError` with clear administrative guidance.

## Consequences
- **Positive**: Zero false pretenses. The system does not claim an external integration is active when it is not.
- **Positive**: Pre-wired provider interface allows dropping in live Koha REST API calls in a future phase without rewriting service or router layers.
