# Security, Multi-Tenant Isolation & RBAC Audit Report

**Files Audited:**
- `src/lib/auth.ts`, `src/lib/rbac.ts`, `src/lib/tenant.ts`
- All `/api/employees/*`, `/api/attendance/*`, `/api/hrm/*`, `/api/leave/*`, `/api/tasks/*` routes.

---

## 1. Authentication & Session Enforcement
- `getSessionUser(req)` verifies HTTP-only `growth_session_token` JWT, checks `user.isActive`, `user.isSuspended`, `employeeProfile.status` (`BLOCKED`/`SUSPENDED`), `client.status` (`INACTIVE`), and `invitation.status` (`REVOKED`) on the server.
- **Unauthenticated Guard Test:** `18/18` core endpoints returned `401 Unauthorized` when called without a session cookie.

## 2. Tenant Isolation & Cross-Employee Access
Verified live against `http://localhost:3000` with two separate `CLIENT` organizations and two `EMPLOYEE` accounts:
- Client A cannot access Client B's Employee 360 (`403`), Attendance History (`403`), or Salary Assignments (`403`).
- Employee A cannot view Employee B's Payslips (`403`) or KYC Documents (`403`).
- Employee A cannot approve leaves (`403`).

## 3. Vulnerabilities Identified & Fixed

| ID | Severity | Vulnerability | Fix Implemented | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-001** | **P0** | `POST /api/hrm/attendance` allowed `EMPLOYEE` or `CLIENT` to pass arbitrary `body.employeeId` without self/tenant check (IDOR). | Enforced self-only for `EMPLOYEE` and `assertEmployeeInTenant` for `CLIENT`. | **PASS** (`403` verified live) |
| **BUG-002** | **P0** | `canApproveLeave` in `rbac.ts` omitted `'CLIENT'`, blocking clients from `/api/hrm/leaves/[id]/approve`. | Added `'CLIENT'` to `canApproveLeave`. | **PASS** |
| **BUG-003** | **P0** | `POST /api/hrm/payroll/reimbursements` allowed `EMPLOYEE` to submit claims for colleagues in the same company; no `amount > 0` check. | Enforced self-only for `EMPLOYEE` and `amount > 0` validation. | **PASS** (`403` verified live) |
| **BUG-004** | **P0** | `POST /api/hrm/helpdesk` (`COMMENT`) only checked `clientId`, allowing Employee A to comment on Employee B's ticket. | Enforced `t.employeeId === ownEmpId` for `EMPLOYEE`. | **PASS** (`tsc` + code verified) |
| **BUG-005** | **P0** | `PATCH /api/employees/[id]` allowed `CLIENT` to modify `clientId` (cross-tenant transfer). | Restricted `clientId` updates to `isAdmin` only. | **PASS** |
| **BUG-012** | **P2** | `regularization/[id]/route.ts` omitted `parentClientId` lookup for delegated client sub-users. | Switched to `getTenantContext(req)`. | **PASS** |

## 4. Remaining Risks / Recommendations
- `JWT_SECRET` falls back to `'growth-india-secret-2026'` if `process.env.JWT_SECRET` is unset — ensure `JWT_SECRET` is strictly set in production `.env`.
- Consider adding rate limiting middleware on `/api/auth/login` and `/api/auth/forgot-password` at the reverse proxy / edge layer.
