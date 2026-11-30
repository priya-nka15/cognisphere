"""Koha catalogue provider — intentional stub until verified."""

from __future__ import annotations

import uuid
from typing import Any

from app.catalogue.providers.base import CatalogueReader, CatalogueWriter
from app.core.exceptions import NotConfiguredError

_MSG = (
    "Koha integration is not configured. "
    "The institution's ILS has not been verified. "
    "Contact your administrator to configure the integration."
)


class KohaCatalogueReader(CatalogueReader):
    """Koha integration stub — not configured."""

    async def search_books(self, db: Any, **kwargs) -> tuple[list, int]:
        raise NotConfiguredError(_MSG)

    async def get_book(self, db: Any, book_id: uuid.UUID) -> Any | None:
        raise NotConfiguredError(_MSG)

    async def get_availability(self, db: Any, book_id: uuid.UUID) -> list:
        raise NotConfiguredError(_MSG)


class KohaCatalogueWriter(CatalogueWriter):
    """Koha integration stub — not configured."""

    async def create_book(self, db: Any, data: Any) -> Any:
        raise NotConfiguredError(_MSG)

    async def update_book(self, db: Any, book_id: uuid.UUID, data: Any) -> Any:
        raise NotConfiguredError(_MSG)

    async def delete_book(self, db: Any, book_id: uuid.UUID) -> None:
        raise NotConfiguredError(_MSG)

    async def add_copies(self, db: Any, book_id: uuid.UUID, copies: list) -> list:
        raise NotConfiguredError(_MSG)
