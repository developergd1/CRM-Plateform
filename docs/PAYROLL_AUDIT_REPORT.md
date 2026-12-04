# HRM & Payroll Engine Audit Report

**Files Audited:**
- `src/services/hrm/payroll.service.ts`
- `src/services/hrm/statutory.service.ts`
- `src/services/hrm/leave.service.ts`
- `src/services/hrm/exception.service.ts`
- `src/services/hrm/adjustment.service.ts`
- `src/app/api/hrm/payroll/{periods,process,approve,finalize,assignments,adjustments,exceptions,payslips,reimbursements,loans}/route.ts`

---

## 1. Payroll Processing Workflow & State Machine
`DRAFT` → `PENDING_REVIEW` (`processPayrollPeriod`) → `APPROVED` (`approvePayrollPeriod`) → `FINALIZED` (`finalizePayrollPeriod`).
- Finalized periods are immutable (`409` on re-process, approve, finalize, or delete).
- Blocking `PayrollException` items prevent `approvePayrollPeriod` and `finalizePayrollPeriod`.

## 2. Mathematical Verification (Independent vs Engine)

### A. LOP Calculation (`calculateEmployeeLopDays` + `processPayrollPeriod`)
- Supports `WORKING_DAYS` (`monthlyCtc / workingDays`), `CALENDAR_DAYS` (`monthlyCtc / calendarDays`), and `PAYABLE_DAYS`.
- Zero-attendance & zero paid leaves with `holdZeroAttendancePay: true` sets `lopDays = workingDays`, `lopDeduction = baseMonthly`, and `status = 'HOLD'`.
- **Fixes Applied (`BUG-008`, `BUG-009`):**
  - `calculateEmployeeLopDays` now excludes declared `Holiday` dates and weights single-day `0.5` unpaid leaves as `0.5` LOP days (not `1.0`).
  - `getPayrollPeriodDetail` and `processPayrollPeriod` now return configured `config.workingDaysPerMonth` instead of hardcoded `26`.

### B. Earnings Split
- `Basic = Math.round(adjustedGross * 0.50)` (or scaled `customConfig.basicAmount`)
- `HRA = Math.round(Basic * 0.40)` (or scaled `customConfig.hraAmount`)
- `Special Allowance = Math.max(0, adjustedGross - (Basic + HRA))`
- `Overtime Pay = Math.round(overtimeHours * overtimeRatePerHour * overtimeMultiplier)`
- `Gross Earnings = adjustedGross + overtimePay + approvedEarningsAdjustments`

### C. Statutory Deductions (India)
1. **EPF:** `12%` of Basic, capped at ₹15,000 wage ceiling (max ₹1,800/month employee + ₹1,800 employer) unless `EXEMPT` or `CUSTOM`.
2. **ESIC:** Eligible when `baseMonthly <= ₹21,000`; `Math.ceil(totalGrossEarnings * 0.0075)` employee, `Math.ceil(totalGrossEarnings * 0.0325)` employer.
3. **Professional Tax (PT):** State-specific slabs (`Maharashtra` ₹200/mo & ₹300 in Feb for gross > ₹10,000; `Karnataka` ₹200/mo for gross > ₹15,000; fallback `ALL`).
4. **TDS (New Regime u/s 115BAC, FY 2025-26):**
   - Standard deduction: ₹75,000; Section 87A rebate: ₹0 tax up to ₹12,00,000 taxable income.
   - **Fix Applied (`BUG-009`):** Added Section 87A **Marginal Relief** above ₹12,00,000 (`annualTax = Math.min(slabTax, taxableIncome - 1200000)` before 4% Cess), eliminating the ₹60,000+ tax cliff at ₹12,10,000 taxable income.
   - **Compliance Advisory:** Annualizing one-time bonuses/overtime (`totalGrossEarnings * 12`) can over-withhold TDS in bonus months; a qualified payroll specialist should confirm whether one-time earnings should be projected ×1 or ×12.

### D. Loans, Reimbursements & Finalization (`BUG-009` Fix)
- **Fix Applied:** Previously `finalizePayrollPeriod` marked approved reimbursements `PAID` and decremented `EmployeeLoan.remainingBalance` even when `record.status === 'HOLD'` or `record.netPay <= 0`. Now loans/reimbursements/adjustments are only settled when `record.status !== 'HOLD' && record.netPay > 0`.
- **Exception Scanner (`exception.service.ts`):** Separated `ZERO_ATTENDANCE_HOLD` (`WARNING`) from `NEGATIVE_NET_SALARY` (`BLOCKING`) and scoped `pendingAdjustments` to `period.clientId`.
