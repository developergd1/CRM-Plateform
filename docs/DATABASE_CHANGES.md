# Database & Persistence Remediation Log (Phase 5)

## Non-Destructive Schema & Storage Strategy
- **Zero destructive schema migrations or data resets**: Existing MongoDB collections and production records remain intact (`npx prisma validate` passing).
- **Volatile `hrmStore` elimination in API endpoints**: Replaced runtime-volatile in-memory mutation & fallback paths with durable MongoDB persistence backed by Prisma ORM models and structured `SystemSetting` ledgers.

## Migrated Persistence Endpoints
1. **HRM Workflows & Custom Form Fields (`/api/hrm/workflows`)**:
   - Migrated workflows from volatile `hrmStore.workflows` to MongoDB (`SystemSetting` key `HRM_WORKFLOWS_ENGINE`), persisting new dynamic rules across server restarts and logging workflow simulation executions to `AuditLog`.
   - Persisted dynamic Custom Form Fields (`HRM_CUSTOM_FIELDS_ENGINE`) so newly added Employee/Candidate fields in `HrmWorkflowEngineView` survive reloads and restarts.
2. **HRM Shift Schedules (`/api/hrm/shifts`)**:
   - Migrated from volatile `hrmStore.shifts` to MongoDB (`SystemSetting` key `HRM_SHIFT_SCHEDULES`) and enriched assigned employee counts dynamically from live `prisma.employee` records.
3. **HRM Organizations (`/api/hrm/organizations`)**:
   - Replaced hardcoded internal headcount/department fixtures with live aggregations over `prisma.employee`.
   - Persisted custom created organizations (`POST`) into MongoDB (`SystemSetting` key `HRM_CUSTOM_ORGANIZATIONS`).
4. **HRM Analytics (`/api/hrm/analytics`)**:
   - Eliminated mock `hrmStore` metrics (`attendancePunctuality: '96.4%'`, `avgDailyHours: '9.2 hrs'`, `goalsAverageScore: 4.8`) and computed real live metrics from `prisma.employee`, `prisma.attendance`, `prisma.leaveRequest`, `prisma.jobOpening`, `prisma.candidate`, `prisma.performanceReview`, and `prisma.helpdeskTicket`.
5. **HRM Employees & Attendance Fallbacks (`/api/hrm/employees`, `/api/hrm/attendance`)**:
   - Removed fallback returns of mock `hrmStore.employees` and `hrmStore.attendance` arrays so empty datasets reflect authentic DB state.
