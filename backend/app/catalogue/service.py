"""Catalogue service layer for managing books and copies."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.catalogue.models import Book, BookCopy
from app.catalogue.providers.base import CatalogueReader, CatalogueWriter
from app.catalogue.providers.local import LocalCatalogueReader, LocalCatalogueWriter
from app.catalogue.schemas import BookCopyCreate, BookCreate, BookUpdate
from app.core.exceptions import NotFoundError


def get_catalogue_reader() -> CatalogueReader:
    # Defaults to local provider as Koha is unconfirmed/unconfigured
    return LocalCatalogueReader()


def get_catalogue_writer() -> CatalogueWriter:
    return LocalCatalogueWriter()


async def list_books(
    db: AsyncSession,
    query: str | None = None,
    subject: str | None = None,
    author: str | None = None,
    year_from: int | None = None,
    year_to: int | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Book], int]:
    reader = get_catalogue_reader()
    return await reader.search_books(
        db,
        query=query,
        subject=subject,
        author=author,
        year_from=year_from,
        year_to=year_to,
        page=page,
        page_size=page_size,
    )


async def get_book_by_id(db: AsyncSession, book_id: uuid.UUID) -> Book:
    reader = get_catalogue_reader()
    book = await reader.get_book(db, book_id)
    if not book:
        raise NotFoundError(f"Book with id {book_id} not found")
    return book


async def create_book(db: AsyncSession, data: BookCreate) -> Book:
    writer = get_catalogue_writer()
    return await writer.create_book(db, data)


async def update_book(db: AsyncSession, book_id: uuid.UUID, data: BookUpdate) -> Book:
    writer = get_catalogue_writer()
    return await writer.update_book(db, book_id, data)


async def delete_book(db: AsyncSession, book_id: uuid.UUID) -> None:
    writer = get_catalogue_writer()
    await writer.delete_book(db, book_id)


async def add_book_copies(
    db: AsyncSession, book_id: uuid.UUID, copies: list[BookCopyCreate]
) -> list[BookCopy]:
    writer = get_catalogue_writer()
    return await writer.add_copies(db, book_id, copies)
