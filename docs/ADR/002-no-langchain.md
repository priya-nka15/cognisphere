# ADR 002: Custom Agentic Execution Pipeline (No LangChain/CrewAI)

## Status
Accepted

## Context
High-level AI frameworks such as LangChain and CrewAI introduce large dependency graphs, breaking changes across minor versions, and opaque execution loops that make strict role-based permission enforcement difficult to audit.

## Decision
We implemented a custom, lightweight tool-calling loop:
- `ToolRegistry` with explicit RBAC role checks (`student`, `librarian`, `admin`).
- Bounded execution loop capped at maximum 5 iterations to prevent runaway token costs or infinite loops.
- Explicit `AuditLog` generation for every tool invocation.

## Consequences
- **Positive**: Total control over execution flow and security boundaries.
- **Positive**: Minimal external dependencies; starts instantaneously and runs deterministically.
