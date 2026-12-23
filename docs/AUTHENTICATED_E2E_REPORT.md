# Independent Authenticated E2E & Browser UI Report — Growth India Platform

**Audit Date:** 2026-12-05  
**Target Server:** Running local `next-server` at `http://127.0.0.1:3000` (`.env` database is production/shared cluster; **no synthetic test accounts were created in live MongoDB** per strict non-contamination policy).  
**Isolated Staging Database Availability:** `NONE` (`mongod` and `docker` are not installed on host; no separate staging MongoDB URI exists in `.env`).

---

## 1. Executive Summary

Because no isolated staging MongoDB database was provisioned on this host, **real authenticated browser portal journeys (`SUPER_ADMIN`, `ADMIN`, `ADMIN_HR`, `CLIENT A/B`, `EMPLOYEE A/B`) could not safely mutate or authenticate against a live staging DB (`BLOCKED` — Safety Control)** without polluting the live `.env` database.

Instead, two complementary verification layers ran honestly:
1. **Live Unauthenticated HTTP & Headless Google Chrome (`1440x900` & `375x812`) Verification (`tests/ui-e2e.test.mjs`)** against `http://127.0.0.1:3000` (`PASS`).
2. **Direct Multi-Role Authenticated API Route Handler E2E (`tests/api-security-isolation.test.mjs` & `tests/payroll-leave-e2e.test.mjs`)** invoking actual Next.js App Router route handlers and services using synthetic in-memory Prisma doubles across all 8 roles (`SUPER_ADMIN`, `ADMIN`, `DELEGATED_ADMIN`, `ADMIN_HR`, `CLIENT A`, `CLIENT B`, `EMPLOYEE A`, `EMPLOYEE B`, `EMPLOYEE (no profile)`).

---

## 2. Live Browser & Unauthenticated Portal Test Matrix (Chrome CDP + HTTP)

Executed via `node --test tests/ui-e2e.test.mjs` using `/usr/bin/google-chrome` headless CDP.

| Test Description | Test Environment | Test Data Type | Expected Result | Actual Result | Status | Relevant Implementation Files |
|---|---|---|---|---|---|---|
| Live security response headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `CSP`, `X-DNS-Prefetch-Control`) | `http://127.0.0.1:3000/` (`next-server`) | Live HTTP GET | All headers present cleanly | Exact match (`200 OK`) | **PASS** | `next.config.mjs`, `tests/ui-e2e.test.mjs` |
| Unauthenticated API fail-closed verification across 7 sensitive routes (`/api/employees`, `/api/clients`, `/api/hrm/payroll/periods`, `/payslips`, `/leaves`, `/admin/invitations`, `/audit-logs`) | `http://127.0.0.1:3000` | Unauthenticated HTTP GET | HTTP `401 Unauthorized` on all 7 | `7/7` returned `401` | **PASS** | All `src/app/api/**/route.ts`, `src/lib/auth.ts` |
| Root portal `/` desktop (`1440x900`) & mobile (`375x812`) render + responsive overflow check + input presence | Headless Chrome CDP on `http://127.0.0.1:3000/` | Live DOM render | Content rendered, email/password inputs present, `scrollWidth <= innerWidth`, 0 JS runtime exceptions | Exact match (`0` exceptions, no horizontal overflow) | **PASS** | `src/app/page.tsx`, `tests/ui-e2e.test.mjs` |
| Admin gateway `/growthIndia` desktop (`1440x900`) & mobile (`375x812`) render + overflow check | Headless Chrome CDP on `/growthIndia` | Live DOM render | Renders cleanly with `0` overflow & `0` exceptions | Exact match | **PASS** | `src/app/growthIndia/[[...slug]]/page.tsx` |
| Password recovery `/forgot-password` render check | Headless Chrome CDP on `/forgot-password` | Live DOM render | Form renders without runtime errors | Exact match | **PASS** | `src/app/forgot-password/page.tsx` |
| Invalid credential POST `/api/auth/login` rejection check | Live `/api/auth/login` (`127.0.0.1:3000`) | Synthetic invalid credential (`example.invalid`) | HTTP `401` without stack trace or account leak | HTTP `401` | **PASS** | `src/app/api/auth/login/route.ts` |

---

## 3. Authenticated Role Portal E2E Coverage Matrix

| Portal / Role Flow | API-Level E2E (Synthetic DB) | Live Browser Login E2E (Staging DB) | Notes & Findings |
|---|---|---|---|
| `SUPER_ADMIN` Full Access & Invitation Governance | **PASS / PARTIAL FAIL** (`tests/api-security-isolation.test.mjs`) | **BLOCKED (No Staging DB)** | Route isolation works on `POST /api/admin/invitations`; `PATCH /api/admin/invitations/[id]` has `P1-SEC-06` escalation gap. |
| `ADMIN` & `DELEGATED_ADMIN` Scoped Permissions | **MIXED (`P0-SEC-05`, `P1-SEC-06`, `P1-SEC-07`)** | **BLOCKED (No Staging DB)** | `/payroll/periods` blocks delegated admin; `/employees/[id]/block` mutates DB before 403 (`P0-SEC-05`); `/hrm/config` lacks delegated check (`P1-SEC-07`). |
| `ADMIN_HR` Restricted Operations | **PASS** (`POST /api/admin/invitations` -> `403`) | **BLOCKED (No Staging DB)** | Blocked cleanly from Super Admin invite creation. |
| `CLIENT A` (CMS+HRM) vs `CLIENT B` (CMS only) Multi-Tenant Flows | **MIXED (`P0-SEC-04`)** | **BLOCKED (No Staging DB)** | Payroll periods, approval, finalization, attendance policy, analytics, documents cleanly isolated; `GET /api/hrm/leaves?employeeId=` leaks balance (`P0-SEC-04`). |
| `EMPLOYEE A` vs `EMPLOYEE B` Self-Service Flows | **MIXED (`P0-SEC-01/02/03`)** | **BLOCKED (No Staging DB)** | Payslips, documents, downloads, leave self-approval blocked (`403`); `GET /api/hrm/pms/appraisals` (`P0-SEC-02`) & empty-profile `GET /api/clients` (`P0-SEC-03`) leaked data. |
| Cross-Browser Cookie Session Persistence, Back/Forward Routing & Live MongoDB Transactions | Verified URL routes compiled cleanly in `next build` (`/admin`, `/client/[[...slug]]`, `/employee/[[...slug]]`, `/growthIndia/[[...slug]]`) | **BLOCKED (No Staging DB)** | Requires dedicated staging MongoDB replica set (`DATABASE_URL` staging) to test real cookie persistence, logout token revocation against MongoDB, and React drawer interactions across all 7 accounts. |

---

## 4. Build & Static Verification Status

| Check | Command | Outcome | Notes |
|---|---|---|---|
| Prisma Schema Validation | `npx prisma validate` | **PASS** | Exit code 0; indexes confirmed on `ActiveUserSession`, `Employee`, `Client`, `PayrollPeriod`, `PayrollRecord`, `Payslip`, `Attendance`, `LeaveRequest`, `EmployeeDocument`, `AuditLog`. |
| TypeScript Type Check | `npx tsc --noEmit` | **PASS** | Exit code 0 (`0` errors). |
| ESLint Check | `npm run lint` | **PASS (with warnings)** | Exit code 0; `react-hooks/exhaustive-deps` and `@next/next/no-img-element` warnings remain, `0` lint errors. |
| Isolated Production Build | `NEXT_DIST_DIR=.next-build npx next build` | **PASS** | Compiled cleanly with all dynamic API and catch-all app routes. (`tsconfig.json` restored cleanly after build). |
