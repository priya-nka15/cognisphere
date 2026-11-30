# Deployment Guide

## 1. Prerequisites
- Docker / Podman with `docker compose`
- Python 3.12+ (for local backend) and Node.js 20+ (for local frontend)

## 2. Quick Start (Local Development)
```bash
# 1. Start PostgreSQL 16 + pgvector
docker compose up -d db

# 2. Backend setup & migrations
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/openlibrary .venv/bin/alembic upgrade head
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/openlibrary .venv/bin/python scripts/seed_demo_data.py
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/openlibrary .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000

# 3. Frontend setup
cd ../frontend
npm install
npm run dev -- --host 0.0.0.0
```

## 3. Environment Variables
- `DATABASE_URL`: PostgreSQL asyncpg connection string
- `JWT_SECRET_KEY`: 32+ char secret key
- `LLM_PROVIDER` / `LLM_API_KEY`: Optional (defaults to `MockLLMClient`)
- `EMBEDDING_PROVIDER` / `EMBEDDING_API_KEY`: Optional (defaults to `MockEmbeddings`)
