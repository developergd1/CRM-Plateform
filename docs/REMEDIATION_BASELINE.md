# Growth India Platform — Remediation Baseline (Phase 0)

**Date:** 2026-12-05  
**Scope:** Baseline inspection prior to Phase 1–9 remediation.

---

## 1. Project Architecture Overview
- **Framework:** Next.js `14.2.15` (App Router, `next dev` running on `:3000`)
- **Language:** TypeScript `^5.6.3` (`strict: true` in `tsconfig.json`)
- **Database & ORM:** MongoDB + Prisma `^5.21.1` (`prisma/schema.prisma`, `1645` lines, `50+` models)
- **Authentication:** Custom JWT cookie (`growth_session_token`, 7d expiry) via `jsonwebtoken` + `bcryptjs`, session cache (`sessionUserCache`, 10s TTL) in `src/lib/auth.ts`. **No `src/middleware.ts` exists.**
- **Environments:**
  - **Admin (`/growthIndia/**`)**: `AdminConsoleShell` → `AdminPlatformGateway`, `CmsPlatformShell` (`CmsDashboardView`, `CmsClientOnboardingView`, `CmsClientsListView`, `CmsSelectedClientShell`, `CmsClientEmsView`), `HrmPlatformShell` (`AdminHrmAnalyticsView`, `HrmConfigurationView`, `HrmWorkflowEngineView`), `AdminAccessManager`.
  - **Client (`/client/**`)**: `ClientPortalShell` → `WORKSPACE` (Overview, Employees, Onboarding, `ClientAttendanceHub`, `LeaveView`, `TaskManager`), `HRM` (`HrmDashboardView`, `EmployeeLifecycleView`, `HrmRecruitmentView`, `HrmPayrollView`, `HrmHelpdeskView`, `HrmOrganizationView`), `SECURITY` (`ClientSubscriptionView`, Block History, `ClientRequestsView`, `SharedAccessManager`).
  - **Employee (`/employee/**`)**: `EmployeePortalShell` → Dashboard, `EmployeeAttendanceView` (`useWorkTracker`), `EmployeeTasksView`, `LeaveView`, `EmployeeRegularizationView`, `EmployeeDocumentsView`, `EmployeePayrollView`, `EmployeeHelpdeskView`, Profile.

---

## 2. Existing Modules & Service Dependencies
- `src/lib/`: `auth.ts`, `rbac.ts`, `tenant.ts`, `prisma.ts`, `routes.ts`, `attendance-calculator.ts`, `session-manager.ts`, `work-policy.ts`, `regularization.ts`, `id-generator.ts`, `hrmStore.ts` (in-memory store), `notifications.ts`, `audit.ts`.
- `src/lib/services/`: `analytics-service.ts`, `automation-service.ts`, `client-service.ts`, `ems-service.ts`, `scheduled-tasks.ts`, `subscription-service.ts`.
- `src/services/hrm/`: `adjustment.service.ts`, `attendance-sync.service.ts`, `config.service.ts`, `exception.service.ts`, `experience.service.ts`, `leave.service.ts`, `payroll.service.ts`, `performance.service.ts`, `recruitment.service.ts`, `statutory.service.ts`.

---

## 3. Identified Critical Files
- Security & Auth: `src/lib/auth.ts`, `src/lib/rbac.ts`, `src/lib/tenant.ts`, `next.config.mjs`, `.env.example`, `src/app/api/auth/**`, `src/app/api/access/accounts/route.ts`, `src/app/api/invitations/**`, `src/app/api/admin/invitations/**`.
- Payroll & Attendance: `src/services/hrm/payroll.service.ts`, `statutory.service.ts`, `leave.service.ts`, `performance.service.ts`, `attendance-sync.service.ts`, `src/lib/attendance-calculator.ts`, `src/lib/session-manager.ts`, `src/lib/regularization.ts`.
- Multi-Tenant APIs: `src/app/api/hrm/**`, `src/app/api/reports/export/route.ts`, `src/app/api/tasks/[id]/**`, `src/app/api/employees/**`, `src/app/api/workforce/**`.

---

## 4. Existing Database Models (Key Highlights from `prisma/schema.prisma`)
- Identity & Access: `User`, `ActiveUserSession`, `Role`, `Permission`, `RolePermission`, `AccountInvitation`, `AdminInvitation`, `AuditLog`, `SystemSetting`.
- Org & EMS: `Client`, `Department`, `Team`, `Employee`, `EmployeeBlockHistory`, `EmployeeDocument`, `Attendance`, `AttendanceBreak`, `WorkSession`, `LeaveRequest`, `LeaveActionHistory`, `Task`, `TaskComment`, `TaskHistory`, `Asset`, `Notification`.
- HRM & Payroll: `HrmConfiguration`, `StatutoryComplianceRule`, `PayrollPeriod`, `SalaryComponent`, `SalaryStructure`, `SalaryStructureComponent`, `EmployeeSalaryAssignment`, `PayrollRecord`, `PayrollEarningItem`, `PayrollDeductionItem`, `PayrollAdjustment`, `PayrollException`, `PayrollApprovalLog`, `ReimbursementClaim`, `EmployeeLoan`, `LoanRepaymentSchedule`, `Payslip`, `LeaveBalance`, `LeaveLedger`, `Goal`, `PerformanceReview`, `PmsAppraisal`, `HrPolicy`, `HrPolicyAcknowledgment`, `HrRequest`, `HelpdeskTicket`, `HelpdeskComment`, `JobOpening`, `Candidate`, `Interview`, `OfferLetter`.
- **Schema Gaps Observed**: `Client` lacks `deals` relation queried by `client-service.ts:56`; `EmployeeSalaryAssignment.customConfig` and `HrmConfiguration.orgMeta` exist in Mongo via raw `$runCommandRaw` rather than Prisma fields; `SalaryStructure`, `SalaryComponent`, `HrPolicy` lack `clientId`; `AttendanceRegularization` & `PasswordResetRequests` live inside single `SystemSetting` JSON blobs; `HrmWorkflow` / `HrmShift` / custom fields rely on volatile `hrmStore`.

---

## 5. Current Build, Schema & Test Status
| Check | Command | Baseline Result |
|---|---|---|
| Environment variables | `.env` keys check | `DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_*` present in `.env`; **`.env.example` contains real DB URI credentials!** |
| Prisma schema validation | `npx prisma validate` | **PASS** (`schema.prisma` is valid) |
| TypeScript check | `npx tsc --noEmit` | **FAIL (Exit 2)** — `TS2353` in `src/lib/services/client-service.ts:56` (`deals` does not exist) |
| ESLint check | `npm run lint` | **HANGS / UNCONFIGURED** — no `.eslintrc.*` exists; `next.config.mjs` sets `eslint.ignoreDuringBuilds: true` and `typescript.ignoreBuildErrors: true` |
| Production build | `npm run build` | Masked by `ignoreBuildErrors: true` & `ignoreDuringBuilds: true`; not run directly over running `next dev` `.next` directory |
| Automated test suite | `find src prisma -name "*.test.*"` | **NONE (0 tests)** |

---

## 6. Confirmed vs Unverified Defects

### Confirmed Defects (Verified by Source, Live HTTP Probes, or Executed Code)
1. **Unauthenticated APIs**: `GET/POST /api/hrm/workflows` (HTTP `200` live), `POST /api/hrm/organizations`.
2. **Account Takeover & Privilege Escalation**: `GET/POST /api/access/accounts` (cross-tenant & admin password reset), `POST /api/invitations/accept` (overwrites existing users by email), `POST /api/hrm/employees` (no role check), `PATCH /api/tasks/[id]` (mass assignment).
3. **Exposed Credentials / Secrets**: `.env.example` holds live MongoDB Atlas URI; `auth.ts` has `'growth-india-secret-2026'` JWT fallback & `Admin@123` bootstrap; no rate limits or lockout enforcement in `login/route.ts`; missing security headers in `next.config.mjs`.
4. **Cross-Tenant IDORs**: `payroll/periods/[id]`, `payroll/assignments`, `payroll/adjustments`, `payroll/exceptions`, `payroll/{process,approve,finalize,structures}`, `hrm/reports`, `reports/export`, `recruitment*`, `performance`, `employees/offboarding PATCH`, `workforce/{shifts,holidays,timesheets}`, `search`, `work-sessions`, `analytics/dashboard`, `reports/workforce`, `assets`, `clients/[id]/audit`, `employees/onboarding`.
5. **Build Failure**: `client-service.ts:56` `TS2353`; missing `.eslintrc.json`; build error suppressions in `next.config.mjs`.
6. **Calculation Defects**: `calculateAttendanceMetrics` midnight-crossing night-shift bug (`CALC-ATT-07` executed FAIL) & local TZ coupling; `processHeartbeat` trusting up to 4h client delta; `payroll.service.ts` bypassing `SalaryStructureComponent`, bypassing DB TDS rates, missing `'WFH'` in `hasWorkedAttendance`, PMS bonus `periodCode` mismatch, `finalizePayrollPeriod` approval bypass & non-atomic loan deductions.
7. **Broken Workflows**: `OffboardingView`, `EmployeeLifecycleView`, `EmployeeRegularizationView`/`EmployeeAttendanceView`, `HrmConfigurationView` (`ceilingAmount` vs `ceiling`), `HrmHelpdeskView`, `/api/hrm/payroll/payslips` blocking `CLIENT`, `AdminLoginView` blocking `ADMIN_HR`, `LoginView`/`ForgotPasswordModal` `type="email"` blocking IDs, `notifications.ts` admin routing.
8. **Volatile Memory / Placeholders**: `hrmStore` in `workflows`, `shifts`, `analytics`, `organizations POST`; hardcoded `HrmShiftsView` timesheets & `ClientReportsView` `98%`; non-functional idle tracking & fake `.internal` document vault.

### Unverified / Blocked Without Live Authenticated Session or External Storage
- Authenticated Playwright E2E click-through across live MongoDB records (requires dedicated synthetic test credentials / isolated test DB so production records remain untouched).
- External cloud object storage (S3/R2/Cloudinary) — currently no storage credentials exist in `.env`.

---

## 7. Potential Migration Risks & Recommended Remediation Sequence
- **Migration Risks**: Strict RBAC/JWT enforcement must preserve valid `ADMIN`, `SUPER_ADMIN`, `ADMIN_HR`, `CLIENT`, and `EMPLOYEE` login sessions (`JWT_SECRET` already exists in `.env`); existing `PayrollPeriod` / `EmployeeSalaryAssignment` documents in MongoDB must remain backward-compatible; raw `$runCommandRaw` fields (`customConfig`, `orgMeta`) should be kept readable while moving toward clean schema support.
- **Sequence**: Phase 1 (P0 Security, Secrets, RBAC Middleware & API Guards) → Phase 2 (P0 Build, ESLint & Prisma TS Stability) → Phase 3 (P0 Payroll & Attendance Integrity + Unit Tests) → Phase 4 (P1 Broken UI↔API Workflows) → Phase 5 (P1 Database Persistence replacing `hrmStore`) → Phase 6 (P2 Placeholders, Idle, Docs & UX) → Phase 8 & 9 (Full Automated Regression Suite & Production Readiness Verification).
