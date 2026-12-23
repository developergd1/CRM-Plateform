# Growth India Platform — Remediation Progress Tracker

**Current Status:** Verification & Sign-Off Complete  
**Current Phase:** Phase 8–9 Complete  
**Baseline Verdict:** 51/100 (NO-GO) -> **Remediated: CONDITIONAL GO (85/100 verified)**

## Phase Checklist
- [x] **Phase 0:** Repository inspection, baseline checks & `docs/REMEDIATION_BASELINE.md`
- [x] **Phase 1 (P0):** Security hardening, secrets cleanup, centralized RBAC/tenant guard (`src/lib/api-guard.ts`), API endpoint lockdown, sliding-window rate limiting, HTTP security headers & security tests (`tests/security.test.mjs`)
- [x] **Phase 2 (P0):** Fixed `client-service.ts` `TS2353`, installed/configured ESLint (`.eslintrc.json`), removed `ignoreDuringBuilds` / `ignoreBuildErrors` from `next.config.mjs`, verified `prisma validate`, `tsc --noEmit`, `lint`, and isolated production build (`NEXT_DIST_DIR=.next-build`)
- [x] **Phase 3 (P0):** Fixed Salary Structure component evaluation, configurable Statutory TDS + Indian FY YTD tracking, `WFH` attendance recognition, `PAYABLE_DAYS` working-day calculation, PMS bonus client `periodCode` sync, `halfDayRatio` LOP, `APPROVED` + transactional finalize + blocking `HOLD` payslips, IST/night-shift attendance math, and server heartbeat wall-clock cap + math unit tests (`tests/payroll-attendance.test.mjs`)
- [x] **Phase 4 (P1):** Repaired Offboarding, Lifecycle, Regularization field alignment, Statutory ceiling/threshold mapping, HR Helpdesk modals, Client Payslips tenant access, Leave overlap/balance validation, `ADMIN_HR` login check, Login identifier `type="text"`, ForgotPassword uniform recovery UI, and Onboarding Wizard custom `'Other'` draft reload
- [x] **Phase 5 (P1):** Migrated volatile `hrmStore` runtime persistence (`workflows`, `customFields`, `shifts`, `organizations`, `analytics`) to MongoDB via `SystemSetting` and live Prisma queries, and documented in `docs/DATABASE_CHANGES.md`
- [x] **Phase 6 (P2):** Replaced static timesheets in `HrmShiftsView` with `/api/workforce/timesheets`, fixed hardcoded `attendanceRate` in `ClientReportsView`, implemented DOM idle detection in `useWorkTracker`, implemented size/magic-byte validated upload + RBAC download streaming (`/api/documents/download/[id]`), replaced native `alert()`/`prompt()` dialogs, and resolved all ESLint errors
- [x] **Phase 8–9:** Full automated unit & security test suite, TypeScript, ESLint, production build & responsive browser verification + `docs/PRODUCTION_READINESS.md`
