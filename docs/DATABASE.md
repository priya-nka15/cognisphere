# Database Architecture

## 1. Engine & Extensions
- **PostgreSQL 16** (`pgvector/pgvector:pg16`)
- **`pgvector`** extension enabled for vector similarity search.
- **GIN Full-Text Search** index on `books.search_vector` (`TSVECTOR`).

## 2. Core Tables & Constraints
- `users`: `id` (UUID PK), `email` (unique), `password_hash` (Argon2id), `role` (`user_role` enum: `student`, `librarian`, `admin`), `failed_login_attempts`, `locked_until`, `is_demo`.
- `refresh_tokens`: `token_hash`, `family_id`, `is_revoked`, `expires_at` (supports rotation & reuse detection).
- `books` & `book_copies`: `search_vector` (`TSVECTOR`), `status` (`copy_status` enum: `available`, `borrowed`, `reserved`, `maintenance`, `lost`).
- `borrow_records`: `status` (`borrow_status` enum: `active`, `returned`, `overdue`), partial unique index on `copy_id` WHERE `status = 'active'` to prevent double-issuing.
- `documents` & `document_chunks`: `doc_type` (`policy`, `learning_material`), `is_authorized`, `authorized_by_id`, `processing_status`, `page_number`, `embedding` (JSON/vector).
- `document_access_logs`: tracks `document_id`, `user_id`, `action`, `created_at`.
- `search_events`: aggregated search telemetry (`query`, `results_count`, `source`, `user_role`).
- `audit_logs`: `actor_id`, `action`, `resource_type`, `resource_id`, `metadata` (JSON).

## 3. Migrations
```bash
cd backend
.venv/bin/alembic upgrade head
```
