# Security Remediation Log (Phase 1)

## Summary of Remediated Vulnerabilities

### 1. Secrets, Authentication & Brute-Force Protection
- **Removed hardcoded JWT fallback (`growth-india-secret-2026`)** in `src/lib/auth.ts`: `getJwtSecret()` now requires `process.env.JWT_SECRET` (minimum 16 characters) and fails closed if missing.
- **Removed hardcoded `'Admin@123'` auto-seeding** in `src/lib/auth.ts` and removed login-time default-admin seeding in `src/app/api/auth/login/route.ts`.
- **Sanitized `.env.example`** to replace live MongoDB Atlas credentials and secrets with safe placeholders.
- **Added sliding-window rate limiting** (`src/lib/rate-limit.ts`) across `/api/auth/login`, `/api/auth/forgot-password`, and `/api/invitations/{verify,accept}`.
- **Eliminated account-status/user enumeration** on `/api/auth/login` (verified `bcrypt.compare` before returning account/client deactivation status) and `/api/auth/forgot-password` (uniform `200` response regardless of identity match; PII stripped from audit logs).
- **Brute-force account lockout**: Increments `failedAttempts` and sets `lockoutUntil` (+15 minutes) after 5 failed login attempts.

### 2. Session Management & Revocation
- **Embedded unique `jti` (`crypto.randomUUID()`)** in issued JWTs and persisted session records in `ActiveUserSession`.
- **Server-side session validation**: `getSessionUser()` checks `ActiveUserSession` validity by `jti`/`token` and rejects revoked sessions immediately.
- **Logout & lifecycle revocation**: `logout`, `block`/`suspend`, `archiveEmployee`, `reset-password`, client suspension/deletion, invitation revocation, and `/api/access/accounts` revocation all call `revokeUserSessions()` to invalidate DB sessions and clear in-memory `sessionUserCache`.

### 3. Privilege Escalation & Invitation Hardening
- **`/api/auth/switch-demo`**: Restricted strictly to non-delegated `SUPER_ADMIN` with fixed persona allowlist; removed arbitrary `directEmail` switching; logged true `actorUserId`.
- **`/api/access/accounts`**: Added `requireClientOrAdmin`, tenant scoping for `CLIENT`, blocked targeting `ADMIN`/`SUPER_ADMIN` or self, and replaced weak passwords with `crypto.randomBytes` temporary passwords.
- **`/api/invitations/*` & `/api/admin/invitations/accept`**: Enforced single-use atomic claims (`updateMany`), 7-day expiry validation, `isStrongPassword` check, permission allowlists + subset checks for delegated inviters, safe public base URL derivation, and blocked overwriting already registered accounts (`409 Conflict`).

### 4. Authorization, Multi-Tenant Isolation & Input Validation
- **Locked down unauthenticated HRM endpoints**: `/api/hrm/workflows`, `/api/hrm/organizations`, `/api/hrm/shifts`, `/api/hrm/policies`.
- **Locked down payroll, recruitment, performance, helpdesk, KYC, reports, search, work-sessions, analytics, assets, offboarding, and onboarding routes** via centralized `src/lib/api-guard.ts` (`requireSession`, `requireAdminAccess`, `requireClientOrAdmin`, `sanitizeCsvCell`, `isSafeDocumentUrl`, `sanitizeError`).
- **Fixed cross-tenant BOLA/IDOR holes**:
  - Added tenant ownership verification on `/api/hrm/payroll/{approve,finalize,exceptions,payslips,assignments,adjustments}`.
  - Added `CLIENT` seat-quota (`canAddEmployee`) and candidate ownership enforcement in `/api/hrm/recruitment/candidates/[id]/convert`.
  - Fixed `archiveEmployee` self-check bug (`userId` comparison) and `EMPLOYEE` mass-assignment vulnerability on `PATCH /api/tasks/[id]`.
  - Fixed CSV formula injection across `/api/hrm/reports` and `/api/reports/export` via `sanitizeCsvCell`.
  - Blocked `javascript:`, `data:`, `vbscript:`, and `.internal/` URLs in policy, KYC, and client document endpoints.
- **Configured HTTP security headers** (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `CSP`, `HSTS` in production) and disabled `X-Powered-By` in `next.config.mjs`.
