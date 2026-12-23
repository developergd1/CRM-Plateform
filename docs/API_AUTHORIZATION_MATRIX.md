# API Authorization & Tenant Isolation Matrix

Legend:
- **SA**: `SUPER_ADMIN` / Non-delegated `ADMIN` / Non-delegated `ADMIN_HR`
- **DA**: Delegated Admin (requires matching permission slug in `delegatedPermissions`)
- **CL**: `CLIENT` (strictly scoped to own `clientDocId` + `assignedModules` check)
- **EM**: `EMPLOYEE` (strictly self-scoped where permitted)

| Endpoint | Methods | Required Role(s) | Delegated Admin Perm | Module Check | Tenant / Ownership Scope |
|---|---|---|---|---|---|
| `/api/auth/login` | `POST` | Public (rate-limited) | N/A | N/A | Account active + brute-force lockout (5 attempts / 15m) |
| `/api/auth/logout` | `POST` | Session optional | N/A | N/A | Revokes `jti` session + clears cache |
| `/api/auth/switch-demo` | `POST` | Non-delegated `SUPER_ADMIN` | Blocked | N/A | Persona allowlist only |
| `/api/access/accounts` | `GET`, `POST` | `ADMIN`, `ADMIN_HR`, `CLIENT` | `all_access` / role gate | N/A | `CLIENT` restricted to own `clientDocId` employees; no Admin targets |
| `/api/invitations` | `GET`, `POST` | `ADMIN`, `ADMIN_HR`, `CLIENT` | `admin-invites` / `clients` | N/A | Subset permission check; `CLIENT` scoped to own tenant |
| `/api/invitations/[id]` | `PATCH`, `DELETE` | `ADMIN`, `ADMIN_HR`, `CLIENT` | `admin-invites` / `clients` | N/A | `CLIENT` can revoke/resend own tenant invites only |
| `/api/hrm/employees` | `GET`, `POST` | `SA`, `DA`, `CL` | `hrm-employees` | `HRM` | `CL` scoped to `clientDocId`; quota check via `canAddEmployee` |
| `/api/hrm/organizations` | `GET`, `POST`, `PATCH` | `SA`, `DA`, `CL` (`GET` units: `EM`) | `hrm-organization` | `HRM` | `POST` Admin only; `CL` scoped to own `clientDocId` |
| `/api/hrm/workflows` | `GET`, `POST` | `SA`, `DA`, `CL` | `hrm-workflows` | `HRM` | Scoped to caller `tenantId` / `clientDocId` |
| `/api/hrm/shifts` | `GET`, `POST` | `GET`: `SA/DA/CL/EM`; `POST`: `SA/DA/CL` | `hrm-shifts` | `HRM` | Scoped to caller `tenantId` / `clientDocId` |
| `/api/hrm/policies` | `GET`, `POST` | `GET`: `HRM` user; `POST` create: `SA/DA/CL` | `hrm-configuration` | `HRM` | `ACKNOWLEDGE` forces self for `EM`, checks tenant for `CL` |
| `/api/hrm/reports` | `GET` | `SA`, `DA`, `CL` | `hrm-reports` | `HRM` | `CL` scoped to `clientDocId`; CSV cells sanitized |
| `/api/hrm/payroll/periods` | `GET`, `POST` | `SA`, `DA`, `CL` | `payroll_admin` | `HRM` | Scoped to `clientDocId` |
| `/api/hrm/payroll/periods/[id]` | `GET`, `DELETE` | `GET`: `SA/DA/CL`; `DELETE`: `ADMIN`/`SUPER_ADMIN` | `payroll_admin` | `HRM` | Period must belong to `clientDocId`; finalized immutable |
| `/api/hrm/payroll/{process,approve,finalize}` | `POST` | `SA`, `DA`, `CL` | `payroll_admin` | `HRM` | Strict period `clientId === clientDocId` check |
| `/api/hrm/payroll/{structures,assignments,adjustments,exceptions}` | `GET`, `POST`, `PATCH` | `SA`, `DA`, `CL` (`PATCH` structures: `SA/DA` only) | `payroll_admin` | `HRM` | `CLIENT` strictly isolated to own employees/exceptions |
| `/api/hrm/payroll/payslips` | `GET` | `SA`, `DA`, `CL`, `EM` | `payroll_admin` | `HRM` | `EM`: self only; `CL`: own org employees only |
| `/api/hrm/recruitment` & `/{interviews,offers}` | `GET`, `POST`, `PATCH`, `DELETE` | `SA`, `DA`, `CL` | `hrm-recruitment` | `HRM` | Owner verified via `requisition.requestedById` |
| `/api/hrm/recruitment/candidates/[id]/convert` | `POST` | `SA`, `DA`, `CL` | `hrm-recruitment` | `HRM` | Candidate ownership + `canAddEmployee` quota check |
| `/api/hrm/performance` | `GET`, `POST` | `SA`, `DA`, `CL`, `EM` | `hrm-performance` | `HRM` | `EM` self-goals/self-review only (`managerRating` stripped); `CL` own org |
| `/api/hrm/helpdesk` | `GET`, `POST` | `SA`, `DA`, `CL`, `EM` | `hrm-helpdesk` | `HRM` | `EM` own tickets only; `CL` own org employees only |
| `/api/reports/export` | `GET` | `SA`, `DA`, `CL` | `reports` (`AUDIT`: `security_audit`) | N/A | All queries tenant-filtered; `AUDIT` Admin only; CSV sanitized |
| `/api/reports` & `/api/reports/workforce` | `GET` | `SA`, `DA`, `CL` (`reports`: Manager+) | `reports` | N/A | Scoped to `clientDocId` for `CLIENT` |
| `/api/analytics/dashboard` | `GET` | `SA`, `DA`, `CL` | `dashboard` | N/A | Strict `clientDocId` filter for `CLIENT` |
| `/api/audit-logs` & `/api/clients/[id]/audit` | `GET` | `ADMIN`, `SUPER_ADMIN`, `DA` | `security_audit` | N/A | Restricted from `ADMIN_HR`, `CLIENT`, `EMPLOYEE` |
| `/api/assets` | `GET`, `POST` | `GET`: All; `POST`: `SA`, `DA` | `employees` | N/A | `EM` own assigned assets; `CL` own employees' assets |
| `/api/documents/kyc` | `GET`, `POST`, `PATCH` | `SA`, `DA`, `CL`, `EM` (`PATCH`: `SA/DA/CL`) | `employees` | N/A | Strict self/tenant verification + URL safety validation |
| `/api/clients/[id]/{departments,documents}` | `GET`, `POST` | `SA`, `DA`, `CL` (`GET` depts also Org) | `clients` | `CMS` | Verified client organization membership + safe `fileUrl` |
| `/api/tasks/[id]` & `/workflow` | `GET`, `PATCH`, `POST` | `SA`, Manager, `CL`, Assignee | Per task access | N/A | Field allowlist prevents mass assignment; `REASSIGN` tenant check |
| `/api/employees/{offboarding,onboarding}` | `GET`, `POST`, `PATCH`, `DELETE` | `SA`, `DA`, `CL` | `hrm-lifecycle` | N/A | Tenant ownership verified on drafts and offboarding records |
| `/api/workforce/{shifts,holidays,timesheets}` | `GET`, `POST`, `DELETE` | `SA`, `DA`, `CL` (`GET` also `EM` self) | `workforce-policy`/`timesheets` | N/A | `CLIENT` cannot delete global/other-client records |
