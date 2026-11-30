"""Local catalogue provider using PostgreSQL with full-text search."""

from __future__ import annotations

import contextlib
import uuid

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.catalogue.models import Author, Book, BookAuthor, BookCopy, CopyStatus
from app.catalogue.providers.base import CatalogueReader, CatalogueWriter
from app.catalogue.schemas import BookCopyCreate, BookCreate, BookUpdate
from app.core.exceptions import NotFoundError


class LocalCatalogueReader(CatalogueReader):
    """Read from local PostgreSQL catalogue."""

    async def search_books(
        self, db: AsyncSession, query: str | None = None, subject: str | None = None,
        author: str | None = None, year_from: int | None = None,
        year_to: int | None = None, page: int = 1, page_size: int = 20,
    ) -> tuple[list[Book], int]:
        stmt = select(Book).options(selectinload(Book.authors), selectinload(Book.copies))
        count_stmt = select(func.count(Book.id))

        # Full-text search or keyword search
        if query:
            is_sqlite = db.bind is not None and db.bind.dialect.name == "sqlite"
            if is_sqlite:
                cond = (
                    Book.title.ilike(f"%{query}%")
                    | Book.subject.ilike(f"%{query}%")
                    | Book.description.ilike(f"%{query}%")
                )
                stmt = stmt.where(cond).order_by(Book.title)
                count_stmt = count_stmt.where(cond)
            else:
                ts_query = func.plainto_tsquery("english", query)
                stmt = stmt.where(
                    Book.search_vector.op("@@")(ts_query)
                ).order_by(
                    func.ts_rank(Book.search_vector, ts_query).desc()
                )
                count_stmt = count_stmt.where(Book.search_vector.op("@@")(ts_query))

        # Filters
        if subject:
            stmt = stmt.where(Book.subject.ilike(f"%{subject}%"))
            count_stmt = count_stmt.where(Book.subject.ilike(f"%{subject}%"))
        if author:
            stmt = stmt.join(BookAuthor).join(Author).where(Author.name.ilike(f"%{author}%"))
            count_stmt = count_stmt.join(BookAuthor).join(Author).where(
                Author.name.ilike(f"%{author}%")
            )
        if year_from:
            stmt = stmt.where(Book.publication_year >= year_from)
            count_stmt = count_stmt.where(Book.publication_year >= year_from)
        if year_to:
            stmt = stmt.where(Book.publication_year <= year_to)
            count_stmt = count_stmt.where(Book.publication_year <= year_to)

        if not query:
            stmt = stmt.order_by(Book.title)

        total = (await db.execute(count_stmt)).scalar() or 0
        books = (
            await db.execute(stmt.offset((page - 1) * page_size).limit(page_size))
        ).scalars().unique().all()

        return list(books), total

    async def get_book(self, db: AsyncSession, book_id: uuid.UUID) -> Book | None:
        result = await db.execute(
            select(Book)
            .options(selectinload(Book.authors), selectinload(Book.copies))
            .where(Book.id == book_id)
        )
        return result.scalar_one_or_none()

    async def get_availability(self, db: AsyncSession, book_id: uuid.UUID) -> list[BookCopy]:
        result = await db.execute(
            select(BookCopy).where(BookCopy.book_id == book_id)
        )
        return list(result.scalars().all())


class LocalCatalogueWriter(CatalogueWriter):
    """Write to local PostgreSQL catalogue."""

    async def create_book(self, db: AsyncSession, data: BookCreate) -> Book:
        book = Book(
            title=data.title,
            isbn=data.isbn,
            subject=data.subject,
            description=data.description,
            publisher=data.publisher,
            publication_year=data.publication_year,
            classification=data.classification,
            is_demo=data.is_demo,
        )
        db.add(book)
        await db.flush()

        # Handle authors
        if data.author_names:
            for name in data.author_names:
                author = await self._get_or_create_author(db, name.strip())
                db.add(BookAuthor(book_id=book.id, author_id=author.id))

        # Update search vector
        await self._update_search_vector(db, book.id)

        await db.commit()

        # Reload with relationships
        reader = LocalCatalogueReader()
        return await reader.get_book(db, book.id)

    async def update_book(self, db: AsyncSession, book_id: uuid.UUID, data: BookUpdate) -> Book:
        reader = LocalCatalogueReader()
        book = await reader.get_book(db, book_id)
        if not book:
            raise NotFoundError("Book not found")

        # Update fields
        for field in ["title", "isbn", "subject", "description", "publisher",
                       "publication_year", "classification"]:
            value = getattr(data, field, None)
            if value is not None:
                setattr(book, field, value)

        # Update authors if provided
        if data.author_names is not None:
            # Clear existing
            await db.execute(
                BookAuthor.__table__.delete().where(BookAuthor.book_id == book_id)
            )
            for name in data.author_names:
                author = await self._get_or_create_author(db, name.strip())
                db.add(BookAuthor(book_id=book.id, author_id=author.id))

        await self._update_search_vector(db, book.id)
        await db.commit()
        return await reader.get_book(db, book_id)

    async def delete_book(self, db: AsyncSession, book_id: uuid.UUID) -> None:
        reader = LocalCatalogueReader()
        book = await reader.get_book(db, book_id)
        if not book:
            raise NotFoundError("Book not found")
        await db.delete(book)
        await db.commit()

    async def add_copies(
        self, db: AsyncSession, book_id: uuid.UUID, copies: list[BookCopyCreate]
    ) -> list[BookCopy]:
        reader = LocalCatalogueReader()
        book = await reader.get_book(db, book_id)
        if not book:
            raise NotFoundError("Book not found")

        new_copies = []
        for c in copies:
            copy = BookCopy(
                book_id=book_id,
                copy_number=c.copy_number,
                location=c.location,
                status=CopyStatus(c.status) if c.status else CopyStatus.AVAILABLE,
            )
            db.add(copy)
            new_copies.append(copy)
        await db.commit()
        return new_copies

    @staticmethod
    async def _get_or_create_author(db: AsyncSession, name: str) -> Author:
        """Find existing author or create new one."""
        result = await db.execute(select(Author).where(Author.name == name))
        author = result.scalar_one_or_none()
        if not author:
            author = Author(name=name)
            db.add(author)
            await db.flush()
        return author

    @staticmethod
    async def _update_search_vector(db: AsyncSession, book_id: uuid.UUID) -> None:
        """Update the search_vector column for a book if using PostgreSQL."""
        if db.bind is not None and db.bind.dialect.name == "sqlite":
            return
        with contextlib.suppress(Exception):
            await db.execute(
                text("""
                    UPDATE books SET search_vector =
                        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                        setweight(to_tsvector('english', coalesce(subject, '')), 'B') ||
                        setweight(to_tsvector('english', coalesce(description, '')), 'C')
                    WHERE id = :book_id
                """),
                {"book_id": book_id},
            )
