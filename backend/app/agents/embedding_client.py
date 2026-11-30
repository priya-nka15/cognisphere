"""Embedding client interfaces for vector search and RAG."""

from __future__ import annotations

import hashlib
import random
from abc import ABC, abstractmethod
from typing import Any

from app.core.config import get_settings


class EmbeddingClient(ABC):
    """Abstract interface for generating vector embeddings."""

    @abstractmethod
    async def embed(self, texts: list[str]) -> list[list[float]]:
        """Embed a list of text strings into vector lists."""
        ...

    @property
    @abstractmethod
    def dimensions(self) -> int:
        """Vector dimensions."""
        ...


class MockEmbeddings(EmbeddingClient):
    """Deterministic mock embedding generator for local dev & testing without external API keys."""

    def __init__(self, dims: int = 384):
        self._dims = dims

    @property
    def dimensions(self) -> int:
        return self._dims

    async def embed(self, texts: list[str]) -> list[list[float]]:
        results = []
        for text in texts:
            # Generate deterministic pseudo-vector using MD5 hash seed of the text
            seed = int(hashlib.md5(text.encode("utf-8")).hexdigest()[:8], 16)
            rng = random.Random(seed)
            raw = [rng.gauss(0, 1) for _ in range(self._dims)]
            # L2 normalize
            norm = sum(x * x for x in raw) ** 0.5 or 1.0
            results.append([round(x / norm, 6) for x in raw])
        return results


class OpenAIEmbeddings(EmbeddingClient):
    """OpenAI embeddings client (e.g. text-embedding-3-small)."""

    def __init__(self, api_key: str, model: str = "text-embedding-3-small", dims: int = 384):
        self.api_key = api_key
        self.model = model
        self._dims = dims

    @property
    def dimensions(self) -> int:
        return self._dims

    async def embed(self, texts: list[str]) -> list[list[float]]:
        import httpx

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": self.model,
            "input": texts,
            "dimensions": self._dims,
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post("https://api.openai.com/v1/embeddings", headers=headers, json=payload)
            res.raise_for_status()
            data = res.json()["data"]
            return [item["embedding"] for item in data]


def get_embedding_client() -> EmbeddingClient:
    """Factory selecting embedding provider. Defaults to MockEmbeddings."""
    settings = get_settings()
    if settings.EMBEDDING_PROVIDER.lower() == "openai" and settings.OPENAI_API_KEY:
        return OpenAIEmbeddings(api_key=settings.OPENAI_API_KEY, dims=settings.EMBEDDING_DIMENSIONS)
    return MockEmbeddings(dims=settings.EMBEDDING_DIMENSIONS)
