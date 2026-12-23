# Payroll, Attendance & Leave Mathematical Validation Report

**Audit Date:** 2026-12-05  
**Scope:** Independent end-to-end validation of `src/services/hrm/payroll.service.ts`, `src/lib/payroll-calculator.ts`, `src/services/hrm/leave.service.ts`, `src/services/hrm/statutory.service.ts`, `src/services/hrm/exception.service.ts`, and `src/lib/attendance-calculator.ts`.

---

## 1. Executive Summary

The core payroll calculation and workflow engine cleanly executes the 4-stage lifecycle (`DRAFT -> PENDING_REVIEW -> APPROVED -> FINALIZED`) with deterministic statutory logic, blocking-exception enforcement, loan closeout inside `prisma.$transaction`, future-dated reimbursement isolation, `HOLD` pay suppression, and finalized immutability locks.

Two subtle non-security functional findings were verified:
1. **`[P2-PAY-01]` Reported `payableDays` / `presentDays` under `CALENDAR_DAYS` & `PAYABLE_DAYS` (`payroll.service.ts:915-916`):** While rupee LOP deduction divides cleanly by `policyDaysForPeriod` (e.g., 31 calendar days), `PayrollRecord.payableDays` and `presentDays` compute `workingDays (26) - lopDays`, outputting `25` instead of `30` on a 31-day calendar-day payroll run.
2. **Global Period Re-Process Cross-Tenant Overwrite (`payroll.service.ts:539-545, 967-976`):** If a global period (`clientId: null`) is re-processed with a non-null `tenantClientId`, `deleteMany` only deletes that client's records while `period.totalGross` / `totalNet` overwrite the period summary with only that single client's totals (mitigated when using client-scoped periods `PAY-<CLIENT>-YYYY-MM`).

---

## 2. Automated Payroll, Leave & Attendance Test Matrix

Executed via `node --test tests/payroll-attendance.test.mjs tests/payroll-leave-e2e.test.mjs` on **2026-12-05**.

| Test Description | Test Environment | Test Data Type | Expected Result | Actual Result | Status | Relevant Implementation Files |
|---|---|---|---|---|---|---|
| Scheduled working days calculation with holidays (`PAYABLE_DAYS`) | Node `v22.14.0` unit test | April 2026 Mon–Fri (22) minus 1 holiday (`2026-04-14`); Mon–Sat (26) | `21` and `26` | `21` and `26` | **PASS** | `src/lib/payroll-calculator.ts`, `tests/payroll-attendance.test.mjs` |
| Structure earnings breakdown (`BASIC` 40%, `HRA` 50% of Basic, `FIXED` prorated Conveyance, balancing Special Allowance) | Node `v22.14.0` unit test | `adjustedGross: 80000`, `baseMonthly: 100000` (0.8 ratio) | Basic `32000`, HRA `16000`, Conveyance `1600`, Special `30400`, Sum = `80000` | Exact match | **PASS** | `src/lib/payroll-calculator.ts`, `tests/payroll-attendance.test.mjs` |
| Section 115BAC New Tax Regime TDS (rebate <= ₹12L, progressive slabs, cess, YTD credit, annualization) | Node `v22.14.0` unit test | ₹1,00,000/mo vs ₹2,00,000/mo + YTD tracking | ₹0 under ₹12L taxable; exact slab tax with cess above ₹12L | Exact match | **PASS** | `src/lib/payroll-calculator.ts`, `tests/payroll-attendance.test.mjs` |
| Attendance calculator (IST shifts & overnight shifts) | Node `v22.14.0` unit test | Day & overnight check-in/out + breaks | Exact net work minutes, late flag, overtime | Exact match | **PASS** | `src/lib/attendance-calculator.ts`, `tests/payroll-attendance.test.mjs` |
| **Full E2E Lifecycle (`DRAFT -> PENDING_REVIEW -> Blocking Exception Gate -> Resolution -> APPROVED -> FINALIZED`)** | Node `v22.14.0` synthetic Prisma DB | April 2026: Emp1 (₹1,50,000/mo, 1 `ABSENT` LOP, 2h OT, `APPROVED` ₹10,000 bonus + `PENDING` ₹99,999 bonus + `APPROVED` ₹1,000 deduction, ₹2,500 Jan/Apr reimb + future reimb, Loan EMI ₹5k / ₹4k bal, PF capped ₹15k, Maharashtra PT slab, TDS); Emp2 (0 attendance) | LOP=1 (`₹5,769`), `OT=₹750`, Bonus=`₹10,000` (Pending ignored), Gross=`₹1,54,981`, PF=`₹1,800/₹1,800`, PT=`₹200`, TDS>0, Reimb=`₹2,500` (future excluded); Pending adjustment triggers `BLOCKING` exception blocking approval; after resolve -> `APPROVED -> FINALIZED`; Loan closes (`CLOSED`, `bal=0`); Emp1 gets 1 payslip; Emp2 `HOLD` gets 0 payslips; `FINALIZED` throws on re-process/approve/finalize | **ALL assertions verified exact match** | **PASS** | `src/services/hrm/payroll.service.ts`, `leave.service.ts`, `statutory.service.ts`, `exception.service.ts`, `tests/payroll-leave-e2e.test.mjs` |
| `[P2-PAY-01]` Reported `payableDays` under `CALENDAR_DAYS` policy | Node `v22.14.0` synthetic Prisma DB | Jan 2026 (31 calendar days), `lopPolicy: CALENDAR_DAYS`, `workingDaysPerMonth: 26`, 1 LOP day | Rupee LOP uses `150000 / 31` AND `payableDays === 30` | Rupee LOP used `31` correctly, **but `payableDays` returned `25` (`26 - 1`)** | **FAIL** | `src/services/hrm/payroll.service.ts:915-916` |
| Live MongoDB replica-set multi-tenant payroll batch concurrency (`$transaction` under load) | Isolated Staging MongoDB | Synthetic client batches | No write-conflict / partial state | **Not Executed (No Staging DB)** | **BLOCKED** | `src/services/hrm/payroll.service.ts:1103` |

---

## 3. Financial Integrity Verification Summary

1. **Annualized Mid-Year TDS Behavior (`getIndianFyMonthsRemaining`):** Confirmed mathematically sound: when processing January (`month = 1`) with ₹0 prior FY YTD records (`April–Dec`), only 3 months remain in the FY (`Jan–Mar`), so ₹1.55L/mo annualizes to ₹4.65L (< ₹12L rebate) yielding ₹0 TDS unless prior FY YTD taxable earnings were recorded in `PayrollRecord`. Running full-year April (`month = 4`) annualizes across 12 months cleanly with positive Section 115BAC TDS.
2. **Idempotency & Immutability:** `FINALIZED` periods cannot be deleted (`DELETE /api/hrm/payroll/periods/[id]` returns `400`), re-processed, re-approved, or re-finalized.
3. **Loan & Reimbursement Settling Safety:** Only `PROCESSED` records with `netPay > 0` enter the finalization settlement loop (`payroll.service.ts:1090`), preventing `HOLD` employees from falsely closing loans or marking unpaid reimbursements as `PAID`.
