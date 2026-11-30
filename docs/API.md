# API Reference

Interactive OpenAPI/Swagger documentation is available at `http://localhost:8000/docs` when the backend is running.

## Key Endpoints
- **Health:** `GET /api/v1/health`
- **Auth:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`
- **Catalogue:** `GET /api/v1/catalogue/books`, `POST /api/v1/catalogue/books`, `POST /api/v1/catalogue/books/{id}/copies`
- **Circulation:** `POST /api/v1/circulation/issue`, `POST /api/v1/circulation/return`, `POST /api/v1/circulation/renew`, `GET /api/v1/circulation/my-loans`, `GET /api/v1/circulation/desk`
- **Documents:** `POST /api/v1/documents/upload`, `POST /api/v1/documents/{id}/authorize`, `GET /api/v1/documents/`
- **AI Agents:** `POST /api/v1/agents/smart-search`, `POST /api/v1/agents/assistance`, `POST /api/v1/agents/operations`, `GET /api/v1/agents/collection-intelligence`
- **Analytics:** `GET /api/v1/analytics/dashboard`
- **Learning Studio:** `POST /api/v1/studio/ask`, `POST /api/v1/studio/summary/{document_id}`, `POST /api/v1/studio/flashcards/{document_id}`, `POST /api/v1/studio/quiz/{document_id}`
- **Admin:** `GET /api/v1/users`, `GET /api/v1/audit/logs`
