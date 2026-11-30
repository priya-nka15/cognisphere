# Open Library Studio — RNSIT

**AI-Powered Smart Library Management and Automation Platform**  
*RNS Institute of Technology (RNSIT), Bengaluru — Department of Computer Science & Engineering*

---

## 🎯 Architecture Overview (Phases 1–3)

Open Library Studio is built as a **Modular Monolith** designed to work independently with its own local catalogue and privacy-preserving audit logs:

- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0 (async), Pydantic v2, Argon2 password hashing (`pwdlib`), JWT token rotation with reuse detection family tracking, structured JSON logging, and Alembic migrations.
- **Database**: PostgreSQL 16 with `pgvector` extension and GIN full-text search indexing on book titles, subjects, and descriptions.
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS 3.4, React Router 6, TanStack Query, and Lucide React icons.

---

## 🚀 Directory Structure

```
open-library-studio/
├── docker-compose.yml              # PostgreSQL 16 + pgvector container
├── .env.example                    # Environment configuration template
├── backend/
│   ├── pyproject.toml              # Dependencies & tool configurations
│   ├── Dockerfile                  # Containerized backend build
│   ├── alembic.ini                 # Database migrations configuration
│   ├── alembic/                    # Async migration scripts
│   ├── scripts/
│   │   └── seed_demo_data.py       # Seed script with realistic academic books & users
│   ├── tests/                      # Pytest test suite (Auth, Catalogue, Circulation)
│   └── app/
│       ├── core/                   # Config, Database, Security, Exceptions, Logging
│       ├── health/                 # Health check endpoint
│       ├── auth/                   # Users, JWT, Argon2, Refresh token rotation
│       ├── users/                  # User management & role administration
│       ├── audit/                  # Immutable audit logs for sensitive operations
│       ├── catalogue/              # Catalogue reader/writer, PostgreSQL FTS, Koha stub
│       ├── circulation/            # Row-locked issue, return, renewal, and loan tracking
│       ├── search/                 # Privacy-preserving search query event analytics
│       └── main.py                 # FastAPI application factory
└── frontend/
    ├── package.json                # React 18, Tailwind 3.4, React Query
    ├── vite.config.ts              # Vite dev server with /api proxy
    ├── tailwind.config.js          # Brand themes and custom styles
    └── src/
        ├── api/client.ts           # Axios client with automatic 401 refresh interceptor
        ├── context/AuthContext.tsx # User session, role state & 1-click switcher
        ├── components/Navbar.tsx   # Top navigation with role indicators
        └── pages/
            ├── LoginPage.tsx       # Sign in with 1-click demo user switchers
            ├── RegisterPage.tsx    # User self-registration
            ├── CataloguePage.tsx   # Real-time book search, subject filters, copy status
            ├── CirculationDeskPage.tsx # Staff desk: issue, return, overdue monitoring
            ├── MyLoansPage.tsx     # Student personal borrowings, due dates & renewal
            └── AdminDashboardPage.tsx  # User management, audit trail & discovery gaps
```

---

## 🔑 Default Demo Credentials

Run `python backend/scripts/seed_demo_data.py` to populate the system:

| Role | Email | Password | Privileges |
|---|---|---|---|
| **Administrator** | `admin@rnsit.ac.in` | `AdminPassword@123` | User roles, status, audit trail, search intelligence |
| **Librarian** | `librarian@rnsit.ac.in` | `LibrarianPassword@123` | Circulation desk, book & copy management |
| **Student (CSE)** | `student1@rnsit.ac.in` | `StudentPassword@123` | Browse catalogue, check availability, view/renew loans |
| **Student (ISE)** | `student2@rnsit.ac.in` | `StudentPassword@123` | Browse catalogue, test overdue notices |

---

## 🛠️ Quickstart

### 1. Start PostgreSQL with pgvector
```bash
docker compose up -d postgres
```

### 2. Run Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Or on Windows: .venv\Scripts\activate
pip install -e .
alembic upgrade head
python scripts/seed_demo_data.py
uvicorn app.main:app --reload --port 8000
```
API Documentation will be live at: `http://localhost:8000/docs`

### 3. Run Frontend
```bash
cd frontend
pnpm install  # or npm install
pnpm dev      # or npm run dev
```
Frontend application will be accessible at: `http://localhost:3000`

---

## 🔒 Security & Concurrency Highlights

1. **Transactional Row Locking**: Prevents simultaneous users from borrowing the same physical copy (`with_for_update()` on `book_copies`).
2. **Borrowing Limits**: Enforces student maximum limit (3 books) and renewal maximum limit (2 renewals) at the service and database layer.
3. **Token Rotation & Family Reuse Detection**: Refresh tokens are single-use; reusing an old token revokes all tokens in that family.
4. **Audit Logging**: Every sensitive operation (book creation/deletion, loan issue, return, renewal, role updates) records actor ID, action, resource, and client IP hash.
5. **Koha Integration Stub**: Explicitly raises `NotConfiguredError` rather than fabricating connection status.
