"""Catalogue router endpoints for books and copies."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import distinct, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit.service import log_action
from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.catalogue import service as catalogue_service
from app.catalogue.models import Book
from app.catalogue.schemas import (
    BookCopyCreate,
    BookCopyResponse,
    BookCreate,
    BookListResponse,
    BookResponse,
    BookUpdate,
    SubjectListResponse,
)
from app.core.database import get_db

router = APIRouter(prefix="/api/v1/catalogue", tags=["catalogue"])


@router.get("/books", response_model=BookListResponse)
async def list_books(
    q: str | None = Query(None, description="Search keyword in title, subject, or description"),
    subject: str | None = Query(None, description="Filter by subject"),
    author: str | None = Query(None, description="Filter by author name"),
    year_from: int | None = Query(None, description="Publication year from"),
    year_to: int | None = Query(None, description="Publication year to"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Search and browse books in catalogue with filters."""
    books, total = await catalogue_service.list_books(
        db=db,
        query=q,
        subject=subject,
        author=author,
        year_from=year_from,
        year_to=year_to,
        page=page,
        page_size=page_size,
    )
    return BookListResponse(
        books=[BookResponse.from_book(b) for b in books],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/subjects", response_model=SubjectListResponse)
async def list_subjects(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Retrieve distinct subject categories for filtering."""
    result = await db.execute(
        select(distinct(Book.subject)).where(Book.subject.isnot(None)).order_by(Book.subject)
    )
    subjects = [s[0] for s in result.all() if s[0]]
    return SubjectListResponse(subjects=subjects)


@router.get("/books/{book_id}", response_model=BookResponse)
async def get_book(
    book_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Get detailed information about a single book including copies."""
    book = await catalogue_service.get_book_by_id(db, book_id)
    return BookResponse.from_book(book)


@router.post("/books", response_model=BookResponse, status_code=status.HTTP_201_CREATED)
async def create_book(
    payload: BookCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Create a new book record (Librarians and Admins only)."""
    book = await catalogue_service.create_book(db, payload)
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="book.create",
        resource_type="book",
        resource_id=str(book.id),
        metadata={"title": book.title, "isbn": book.isbn},
    )
    return BookResponse.from_book(book)


@router.put("/books/{book_id}", response_model=BookResponse)
async def update_book(
    book_id: uuid.UUID,
    payload: BookUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Update a book record (Librarians and Admins only)."""
    book = await catalogue_service.update_book(db, book_id, payload)
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="book.update",
        resource_type="book",
        resource_id=str(book.id),
        metadata={"title": book.title},
    )
    return BookResponse.from_book(book)


@router.delete("/books/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_book(
    book_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Delete a book record (Librarians and Admins only)."""
    await catalogue_service.delete_book(db, book_id)
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="book.delete",
        resource_type="book",
        resource_id=str(book_id),
    )


@router.post("/books/{book_id}/copies", response_model=list[BookCopyResponse], status_code=status.HTTP_201_CREATED)
async def add_copies(
    book_id: uuid.UUID,
    copies: list[BookCopyCreate],
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Add new physical copies to an existing book."""
    created_copies = await catalogue_service.add_book_copies(db, book_id, copies)
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="book.copies.add",
        resource_type="book",
        resource_id=str(book_id),
        metadata={"count": len(created_copies)},
    )
    return [BookCopyResponse.model_validate(c) for c in created_copies]


@router.patch("/copies/{copy_id}/status", response_model=BookCopyResponse)
async def update_copy_status(
    copy_id: uuid.UUID,
    status_value: str = Query(..., pattern="^(available|borrowed|reserved|maintenance|lost)$"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Update a physical book copy's status (Librarian/Admin only)."""
    from sqlalchemy import select
    from app.catalogue.models import BookCopy, CopyStatus
    from app.core.exceptions import NotFoundError

    copy = (await db.execute(select(BookCopy).where(BookCopy.id == copy_id))).scalar_one_or_none()
    if not copy:
        raise NotFoundError("Book copy not found")

    copy.status = CopyStatus(status_value)
    await db.commit()
    await db.refresh(copy)

    await log_action(
        db=db,
        actor_id=current_user.id,
        action="book.copy.status_update",
        resource_type="book_copy",
        resource_id=str(copy_id),
        metadata={"status": status_value},
    )
    return BookCopyResponse.model_validate(copy)
