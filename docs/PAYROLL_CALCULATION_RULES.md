# Payroll & Attendance Calculation Rules (Phase 3 Verified)

## 1. Attendance & Session Timekeeping
- **Timezone Normalization (`src/lib/attendance-calculator.ts`)**: All shift-start and grace-period checks anchor timestamps in **IST (`Asia/Kolkata`, UTC+05:30)** independent of server host OS timezone.
- **Overnight Shift Support**: Evaluates scheduled shift start across `[D-1, D, D+1]` and selects the closest shift start to the employee's punch-in time, eliminating false-on-time bugs for post-midnight night-shift punches.
- **Combined Attendance Edit (`POST /api/hrm/attendance`)**: Supports simultaneous `checkInTime` + `checkOutTime` updates in both `CHECK_IN` and `CHECK_OUT` flows using `calculateAttendanceMetrics`.
- **Heartbeat Wall-Clock Guard (`src/lib/session-manager.ts`)**: Clamps client-reported active/idle deltas strictly to server wall-clock elapsed time since `lastHeartbeatAt` (+10s skew, max 3600s) and rejects active-time increments when not checked in.

## 2. LOP & Working Days Governance
- **Approved Leave & Half-Day LOP (`src/services/hrm/leave.service.ts`)**:
  - Reads organization `workDays`, client holidays, and `halfDayRatio` (default `0.5`) from `getClientAttendancePolicy()`.
  - Treats `WFH`, `PRESENT`, `LATE`, `FULL_DAY`, `EARLY_EXIT`, `HALF_DAY`, and `ON_LEAVE` as valid non-zero worked/covered statuses (`hasWorkedAttendance`).
- **LOP Policies (`src/lib/payroll-calculator.ts`)**:
  - `WORKING_DAYS`: `(Base Monthly CTC / workingDaysPerMonth) × lopDays`
  - `CALENDAR_DAYS`: `(Base Monthly CTC / calendarDays) × lopDays`
  - `PAYABLE_DAYS`: `(Base Monthly CTC / countScheduledWorkDaysInMonth(workDays, holidays)) × lopDays` (replaces hardcoded `calendarDays - 4`).

## 3. Salary Structure, Adjustments, Statutory TDS & Finalization
- **Dynamic Salary Structure Evaluation (`calculateStructureEarnings`)**: Evaluates active `SalaryStructureComponent` rows (`PERCENTAGE`, `FIXED` prorated, and balancing `FORMULA` allowance) before falling back to 50% Basic / 40% HRA / Special Allowance.
- **PMS Bonus Period Sync (`src/services/hrm/performance.service.ts`)**: Generates client-scoped `periodCode` (`PAY-${clientId.slice(-6)}-${year}-${month}`) matching `createPayrollPeriod`.
- **Configurable TDS & YTD Credit (`calculateTdsDeduction`)**: Evaluates `StatutoryRule` settings (`FIXED`, `FLAT_PERCENTAGE`, or Section 115BAC slabs / custom `slabConfigJson`) incorporating prior Financial Year taxable income and TDS already withheld (`priorTdsPaidYtd`).
- **Reimbursements & Atomic Finalization (`finalizePayrollPeriod`)**:
  - Enforces `period.status === 'APPROVED'` when `requireAdminSignoffForPayroll` is active.
  - Blocks publishing `Payslip` records for `HOLD` or `₹0` net pay records.
  - Scopes reimbursement payouts strictly to `claimDate <= period.endDate`.
  - Executes payslip generation, reimbursement settlement, adjustment settlement, loan EMI amortization, and period locking atomically inside `prisma.$transaction`.
