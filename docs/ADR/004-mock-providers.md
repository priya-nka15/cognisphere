# ADR 004: Mock-First AI Provider Strategy

## Status
Accepted

## Context
The system must run and pass tests in automated CI environments and on local developer workstations without committing secret API keys or requiring paid LLM subscriptions.

## Decision
All AI interfaces (`LLMClient`, `EmbeddingClient`) feature built-in local mock implementations (`MockLLMClient`, `MockEmbeddings`) selected by default:
- Deterministic pseudo-embeddings generated from text hashes.
- Intelligent mock responses grounded in local catalogue and policy documents.
- Optional seamless toggle to OpenAI or local Ollama when configured.

## Consequences
- **Positive**: Zero API key required to start, evaluate, and test the platform.
