"""Abstract base classes for catalogue providers."""

from __future__ import annotations

import uuid
from abc import ABC, abstractmethod
from typing import Any


class CatalogueReader(ABC):
    """Interface for reading catalogue data."""

    @abstractmethod
    async def search_books(
        self, db: Any, query: str | None = None, subject: str | None = None,
        author: str | None = None, year_from: int | None = None,
        year_to: int | None = None, page: int = 1, page_size: int = 20,
    ) -> tuple[list, int]:
        """Search books with filters. Returns (books, total_count)."""
        ...

    @abstractmethod
    async def get_book(self, db: Any, book_id: uuid.UUID) -> Any | None:
        """Get a single book by ID."""
        ...

    @abstractmethod
    async def get_availability(self, db: Any, book_id: uuid.UUID) -> list:
        """Get copy availability for a book."""
        ...


class CatalogueWriter(ABC):
    """Interface for writing catalogue data."""

    @abstractmethod
    async def create_book(self, db: Any, data: Any) -> Any:
        """Create a new book."""
        ...

    @abstractmethod
    async def update_book(self, db: Any, book_id: uuid.UUID, data: Any) -> Any:
        """Update an existing book."""
        ...

    @abstractmethod
    async def delete_book(self, db: Any, book_id: uuid.UUID) -> None:
        """Delete a book."""
        ...

    @abstractmethod
    async def add_copies(self, db: Any, book_id: uuid.UUID, copies: list) -> list:
        """Add copies to a book."""
        ...
