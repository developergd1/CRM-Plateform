# Attendance Engine Audit Report

**Files Audited:**
- `src/lib/attendance-calculator.ts`
- `src/lib/work-policy.ts`
- `src/lib/regularization.ts`
- `src/services/hrm/attendance-sync.service.ts`
- `src/app/api/attendance/{check-in,check-out,break/start,break/end,heartbeat,today,history,regularization}/route.ts`
- `src/app/api/hrm/attendance/route.ts`

---

## 1. Policy Hierarchy & Configuration
`getEffectiveWorkPolicy` (`src/lib/work-policy.ts`) resolves policies in strict precedence:
1. **Employee Override** (`WORK_POLICY_EMP_<id>` + `Employee.shiftStartTime` / `shiftEndTime`)
2. **Client Policy** (`WORK_POLICY_CLIENT_<clientId>`)
3. **Global Platform Policy** (`WORK_POLICY_GLOBAL`)
4. **Default Fallback** (`shiftStartTime: '09:30'`, `shiftEndTime: '18:30'`, `requiredDailyHours: 8.0`, `gracePeriodMinutes: 15`, `halfDayThresholdHours: 4.5`, `breakLimitMinutes: 60`, `regularizationWindowDays: 7`)

## 2. Core Calculation Rules & Verified Behavior

### A. Gross & Net Working Duration
- `attendanceDurationSeconds = Math.max(0, floor(((checkOut || now) - checkIn) / 1000))`
- `totalBreakSeconds` = sum of `(breakEndTime || now) - breakStartTime` across all `AttendanceBreak` rows.
- `netWorkSeconds`: uses `sessionActiveSeconds` when `> 0` (to prevent inflated hours if a tab/PC was closed without punching out), otherwise `Math.max(0, attendanceDurationSeconds - totalBreakSeconds)`.
- **Verified:** 9h shift (`09:30`–`18:30`) with 1h break (`13:00`–`14:00`) = `480m` (8h) net work, `60m` break, `0` OT, status `PRESENT`.

### B. Early Arrival & Late Arrival
- **Early Arrival:** Arriving 30m or 1h before shift start does **not** grant overtime unless total `netWorkSeconds > requiredSeconds` after punch-out. Early arrival does not offset late arrival.
- **Late Arrival:** Checked against `shiftStartTime + gracePeriodMinutes`.
  - **Fix Applied (`BUG-006`):** Previously `policy.shiftStartTime.split(':').map(Number)` produced `NaN` / `Invalid Date` for `'FLEXIBLE'` shifts, and `policy.gracePeriodMinutes || 15` ignored `0` grace. Now `'FLEXIBLE'`/`'NONE'` skips late checks and `??` preserves `0` grace.

### C. Overtime & Early Exit
- `isEarlyCheckout = checkOut !== null && netWorkSeconds < (requiredSeconds - 1800)` (30m buffer).
- `overtimeMinutes = checkOut !== null && netWorkSeconds > requiredSeconds ? floor((netWorkSeconds - requiredSeconds) / 60) : 0`.

### D. Status Classification (`PRESENT`, `LATE`, `HALF_DAY`, `EARLY_EXIT`, `ABSENT`, `WFH`, `ON_LEAVE`)
- No `checkIn` → `ABSENT`
- Checked out:
  - `netWorkSeconds >= requiredSeconds` → `isLate ? 'LATE' : (currentStatus === 'WFH' ? 'WFH' : 'PRESENT')` (Late arrival who completes full 8h is `LATE`, not `HALF_DAY`.)
  - `netWorkSeconds >= halfDaySeconds` → `HALF_DAY`
  - `netWorkSeconds < halfDaySeconds` → `EARLY_EXIT` (**Fixed `BUG-006`:** previously `3600s <= netWorkSeconds < halfDaySeconds` erroneously returned `HALF_DAY`!)

## 3. Auto-Absent Synchronization (`attendance-sync.service.ts`)
- Runs up to **yesterday** (`yesterdayStr`) so today's active shift is never prematurely marked `ABSENT`.
- Idempotent: checks `existingDates` (`employeeId, date` unique key) and catches concurrent unique constraint errors.
- Respects `Employee.joiningDate`, configured `workDays` (default Mon–Fri), approved paid leaves, and **Holidays** (**Fixed `BUG-008`:** now queries `getHolidays({ year, clientId })` so declared holidays are skipped).
- Approved `UNPAID`/`LOP` leaves are recorded as `ABSENT` with remark `'Approved Unpaid Leave (LOP)'`.

## 4. Attendance Regularization (`regularization.ts`)
- Enforces `regularizationWindowDays` and prevents duplicate `PENDING` requests for the same date.
- **Fixes Applied (`BUG-007`):**
  - Rejects future dates (`diffDays < 0`).
  - Validates `checkOutTime > checkInTime` on approval.
  - Uses `calculateAttendanceMetrics` + `getEffectiveWorkPolicy` instead of hardcoded `- 60` break minutes and hardcoded `'PRESENT'` status, ensuring half-day regularizations and shift policies propagate accurately to Payroll.
