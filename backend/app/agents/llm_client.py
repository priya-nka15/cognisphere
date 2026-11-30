"""Abstract and concrete LLM client interfaces.
Works out of the box with MockLLMClient when no API key is provided.
"""

from __future__ import annotations

import json
from abc import ABC, abstractmethod
from typing import Any

from pydantic import BaseModel

from app.core.config import get_settings


class ToolCall(BaseModel):
    id: str
    name: str
    arguments: dict[str, Any]


class LLMResponse(BaseModel):
    content: str
    tool_calls: list[ToolCall] = []
    finish_reason: str = "stop"
    is_mock: bool = False


class LLMClient(ABC):
    """Abstract base class for all LLM providers."""

    @abstractmethod
    async def chat(
        self,
        messages: list[dict[str, str]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        """Send chat messages and optional tool definitions to LLM."""
        ...

    @abstractmethod
    async def health_check(self) -> dict[str, Any]:
        """Check provider connectivity status."""
        ...


class MockLLMClient(LLMClient):
    """Local mock LLM client for testing without external API credentials."""

    async def chat(
        self,
        messages: list[dict[str, str]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        user_message = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                user_message = m.get("content", "").lower()
                break

        # If tools are provided and user is searching books, simulate a tool call
        if tools and ("search" in user_message or "find" in user_message or "book" in user_message or "algorithm" in user_message):
            search_tool = next((t for t in tools if t.get("name") in ["search_catalogue", "search_books"]), None)
            if search_tool:
                # Extract query keyword
                q = user_message.replace("search", "").replace("for", "").replace("find", "").strip()
                return LLMResponse(
                    content="",
                    tool_calls=[
                        ToolCall(
                            id="call_mock_1",
                            name=search_tool["name"],
                            arguments={"query": q or "algorithm"},
                        )
                    ],
                    finish_reason="tool_calls",
                    is_mock=True,
                )

        # Policy & Library question response
        if "timing" in user_message or "hours" in user_message or "open" in user_message:
            return LLMResponse(
                content="Based on RNSIT Library Policy (Section 1.2): The central library is open Monday through Saturday from 8:30 AM to 8:00 PM. During semester examinations, the reading hall remains accessible until 10:00 PM.",
                is_mock=True,
            )

        if "borrow" in user_message or "limit" in user_message:
            return LLMResponse(
                content="According to RNSIT Circulation Policy: Undergraduate students may borrow up to 3 books simultaneously for a duration of 14 days, renewable up to 2 times provided there are no active reservation holds.",
                is_mock=True,
            )

        # Default helpful assistant response
        return LLMResponse(
            content=f"[Open Library Studio Assistant (Local Engine)]: I processed your query: '{user_message}'. The academic catalogue and document repository are ready.",
            is_mock=True,
        )

    async def health_check(self) -> dict[str, Any]:
        return {"status": "ok", "provider": "mock", "ready": True}


class OpenAICompatibleClient(LLMClient):
    """OpenAI-compatible client (OpenAI, Azure, vLLM, FastChat)."""

    def __init__(self, api_key: str, base_url: str = "https://api.openai.com/v1", model: str = "gpt-4o-mini"):
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.model = model

    async def chat(
        self,
        messages: list[dict[str, str]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        import httpx

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
        }
        if tools:
            payload["tools"] = [{"type": "function", "function": t} for t in tools]

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{self.base_url}/chat/completions", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            choice = data["choices"][0]
            msg = choice["message"]

            tool_calls = []
            if "tool_calls" in msg and msg["tool_calls"]:
                for tc in msg["tool_calls"]:
                    fn = tc["function"]
                    args = json.loads(fn["arguments"]) if isinstance(fn["arguments"], str) else fn["arguments"]
                    tool_calls.append(ToolCall(id=tc["id"], name=fn["name"], arguments=args))

            return LLMResponse(
                content=msg.get("content") or "",
                tool_calls=tool_calls,
                finish_reason=choice.get("finish_reason", "stop"),
                is_mock=False,
            )

    async def health_check(self) -> dict[str, Any]:
        import httpx
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.get(f"{self.base_url}/models", headers={"Authorization": f"Bearer {self.api_key}"})
                return {"status": "ok" if res.status_code == 200 else "degraded", "provider": "openai"}
        except Exception as e:
            return {"status": "unreachable", "provider": "openai", "error": str(e)}


class OllamaClient(LLMClient):
    """Local inference via Ollama server."""

    def __init__(self, base_url: str = "http://localhost:11434", model: str = "llama3.2"):
        self.base_url = base_url.rstrip("/")
        self.model = model

    async def chat(
        self,
        messages: list[dict[str, str]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        import httpx

        payload: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "options": {"temperature": temperature},
        }
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(f"{self.base_url}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()
            return LLMResponse(
                content=data["message"]["content"],
                is_mock=False,
            )

    async def health_check(self) -> dict[str, Any]:
        import httpx
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.get(f"{self.base_url}/api/tags")
                return {"status": "ok" if res.status_code == 200 else "degraded", "provider": "ollama"}
        except Exception as e:
            return {"status": "offline", "provider": "ollama", "error": str(e)}


def get_llm_client() -> LLMClient:
    """Factory selecting configured LLM client. Defaults safely to MockLLMClient."""
    settings = get_settings()
    provider = settings.LLM_PROVIDER.lower()

    if provider == "openai" and settings.OPENAI_API_KEY:
        return OpenAICompatibleClient(api_key=settings.OPENAI_API_KEY, model=settings.OPENAI_MODEL)
    elif provider == "ollama":
        return OllamaClient(base_url=settings.OLLAMA_BASE_URL, model=settings.OLLAMA_MODEL)
    return MockLLMClient()
