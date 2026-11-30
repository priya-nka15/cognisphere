# Security Model

## 1. Authentication
- **Password Hashing:** Argon2id via `pwdlib[argon2]`.
- **Access Tokens:** Short-lived JWT (15 minutes, HS256).
- **Refresh Tokens:** 7-day HTTP-only cookie with `family_id` rotation. Reusing a revoked token revokes the entire token family.
- **Brute-Force Protection:** 5 consecutive failed logins lock the account for 15 minutes.

## 2. Authorization (RBAC & Ownership)
- Enforced on every backend route via `get_current_user` and `require_role(...)`.
- Students can only view their own loans (`/api/v1/circulation/my-loans`) and cannot access `/api/v1/circulation/desk`, `/api/v1/users`, `/api/v1/audit/logs`, or `/api/v1/agents/operations`.

## 3. AI & Document Security
- **Explicit Authorization:** Uploading a PDF sets `is_authorized=False`. A librarian/admin must explicitly authorize it before RAG/Studio indexing.
- **Prompt Injection Mitigation:** Retrieved chunks are sanitized (`_sanitize_untrusted_text`) and wrapped as untrusted data.
- **Human-in-the-Loop:** Operations Agent only prepares `draft` actions (`requires_approval=True`) and logs every invocation to `audit_logs`.
