# Development Guide

## Running Tests
Tests require the PostgreSQL container (`ols-postgres`) and the `openlibrary_test` database:
```bash
docker compose up -d db
cd backend
.venv/bin/ruff check .
.venv/bin/pytest -v
```

## Frontend Build & Typecheck
```bash
cd frontend
npm run build
```
