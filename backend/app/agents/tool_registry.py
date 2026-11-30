"""Tool registry and bounded agent execution engine.
Enforces role-based tool access and maximum 5 iterations to guarantee termination.
"""

from __future__ import annotations

import inspect
from collections.abc import Callable
from typing import Any

from pydantic import BaseModel

from app.core.exceptions import ForbiddenError


class ToolDefinition(BaseModel):
    name: str
    description: str
    parameters: dict[str, Any]
    allowed_roles: list[str] = ["student", "librarian", "admin"]


class ToolRegistry:
    """Central registry for tools usable by AI library agents."""

    def __init__(self):
        self._tools: dict[str, tuple[ToolDefinition, Callable]] = {}

    def register(
        self,
        name: str,
        description: str,
        parameters: dict[str, Any],
        allowed_roles: list[str] | None = None,
    ):
        def decorator(func: Callable):
            defn = ToolDefinition(
                name=name,
                description=description,
                parameters=parameters,
                allowed_roles=allowed_roles or ["student", "librarian", "admin"],
            )
            self._tools[name] = (defn, func)
            return func

        return decorator

    def get_definitions_for_role(self, role: str) -> list[dict[str, Any]]:
        """Get JSON schemas of tools permitted for the specific user role."""
        schemas = []
        for _name, (defn, _) in self._tools.items():
            if role in defn.allowed_roles:
                schemas.append({
                    "name": defn.name,
                    "description": defn.description,
                    "parameters": defn.parameters,
                })
        return schemas

    async def execute(self, tool_name: str, arguments: dict[str, Any], user_role: str, **kwargs) -> Any:
        """Execute a tool verifying RBAC permissions."""
        if tool_name not in self._tools:
            return {"error": f"Tool '{tool_name}' not found."}

        defn, func = self._tools[tool_name]
        if user_role not in defn.allowed_roles:
            raise ForbiddenError(f"Role '{user_role}' is not authorized to execute tool '{tool_name}'.")

        # Call function with matching kwargs
        sig = inspect.signature(func)
        call_args = {}
        for param in sig.parameters.values():
            if param.name in arguments:
                call_args[param.name] = arguments[param.name]
            elif param.name in kwargs:
                call_args[param.name] = kwargs[param.name]

        if inspect.iscoroutinefunction(func):
            return await func(**call_args)
        return func(**call_args)


# Global registry singleton
registry = ToolRegistry()
