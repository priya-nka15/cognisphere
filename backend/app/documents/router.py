"""Documents API router for uploading, authorizing, listing, and semantic search."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit.service import log_action
from app.auth.dependencies import get_current_user, require_role
from app.auth.models import User
from app.core.database import get_db
from app.documents import service as doc_service
from app.documents.schemas import DocumentResponse, SemanticSearchResult
from app.documents.storage import save_uploaded_file

router = APIRouter(prefix="/api/v1/documents", tags=["documents"])


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document_endpoint(
    title: str = Form(...),
    doc_type: str = Form("learning_material"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload academic PDF document. Remains pending until authorized by librarian."""
    if file.content_type != "application/pdf":
        from fastapi import HTTPException
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (application/pdf) are allowed",
        )
    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File exceeds maximum 25MB size limit",
        )
    stored_path, size = await save_uploaded_file(content, file.filename or "doc.pdf")

    doc = await doc_service.upload_document(
        db=db,
        title=title,
        doc_type=doc_type,
        file_path=stored_path,
        size_bytes=size,
        user_id=current_user.id,
    )
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="document.upload",
        resource_type="document",
        resource_id=str(doc.id),
        metadata={"title": title, "size": size},
    )
    return doc


@router.post("/{document_id}/authorize", response_model=DocumentResponse)
async def authorize_document_endpoint(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("librarian", "admin")),
):
    """Authorize an uploaded document for AI parsing and vector search (Librarian/Admin)."""
    doc = await doc_service.authorize_document(db=db, document_id=document_id, librarian_id=current_user.id)
    await log_action(
        db=db,
        actor_id=current_user.id,
        action="document.authorize",
        resource_type="document",
        resource_id=str(document_id),
    )
    return doc


@router.get("", response_model=list[DocumentResponse])
async def list_documents_endpoint(
    doc_type: str | None = Query(None),
    authorized_only: bool = Query(True),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List accessible documents (students see authorized only, staff can see pending)."""
    auth_filter = not (not authorized_only and current_user.role in ["librarian", "admin"])
    return await doc_service.list_documents(db=db, doc_type=doc_type, authorized_only=auth_filter)


@router.get("/search", response_model=list[SemanticSearchResult])
async def search_documents_endpoint(
    q: str = Query(..., min_length=2),
    doc_type: str | None = Query(None),
    top_k: int = Query(5, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Perform semantic vector similarity search across all authorized documents."""
    return await doc_service.semantic_search(
        db=db,
        query=q,
        doc_type=doc_type,
        top_k=top_k,
        user_id=current_user.id,
    )
