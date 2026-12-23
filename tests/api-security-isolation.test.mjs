import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import jwt from 'jsonwebtoken';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const TEST_JWT_SECRET = 'test-audit-secret-key-do-not-use-in-prod-32chars';

process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.NODE_ENV = 'test';

function loadTsModule(relPath, mocks = {}, cache = new Map()) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const dir = path.dirname(fullPath);

  const customRequire = (specifier) => {
    if (mocks[specifier]) return mocks[specifier];
    if (specifier.startsWith('@/')) {
      const targetRel = 'src/' + specifier.slice(2);
      if (mocks[targetRel]) return mocks[targetRel];
      for (const ext of ['.ts', '.tsx', '.js']) {
        const candidate = path.join(ROOT, targetRel + ext);
        if (fs.existsSync(candidate)) {
          if (cache.has(candidate) && Object.keys(mocks).length === 0) return cache.get(candidate).exports;
          return loadTsModule(targetRel + ext, mocks, cache);
        }
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const resolvedAbs = path.resolve(dir, specifier);
      const targetRel = path.relative(ROOT, resolvedAbs).replace(/\\/g, '/');
      if (mocks[targetRel]) return mocks[targetRel];
      for (const ext of ['.ts', '.tsx', '.js']) {
        const candidate = resolvedAbs + ext;
        if (fs.existsSync(candidate)) {
          return loadTsModule(targetRel + ext, mocks, cache);
        }
      }
    }
    return require(specifier);
  };

  new vm.Script(`(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`, {
    filename: fullPath,
  }).runInThisContext()(mod.exports, customRequire, mod, fullPath, dir);
  return mod.exports;
}

class MockNextResponse {
  constructor(body, init = {}) {
    this.status = init.status || 200;
    this.headers = new Map(Object.entries(init.headers || {}));
    this.body = body;
  }
  async json() {
    return this.body;
  }
  static json(body, init = {}) {
    return new MockNextResponse(body, init);
  }
}

const nextServerMock = {
  NextResponse: MockNextResponse,
  NextRequest: class {},
};

function makeReq({ url = 'http://localhost:3000/api/test', method = 'GET', token = null, body = null, headers = {} } = {}) {
  const hdr = new Map(Object.entries(headers));
  if (token && !hdr.has('cookie')) {
    hdr.set('cookie', `growth_session_token=${token}`);
  }
  return {
    url,
    method,
    nextUrl: new URL(url),
    headers: {
      get: (k) => hdr.get(k.toLowerCase()) ?? hdr.get(k) ?? null,
    },
    cookies: {
      get: (name) => (name === 'growth_session_token' && token ? { name, value: token } : undefined),
    },
    async json() {
      return body ?? {};
    },
  };
}

/**
 * Builds an isolated synthetic multi-tenant in-memory Prisma double with 8 synthetic accounts:
 * - SUPER_ADMIN
 * - ADMIN
 * - DELEGATED_ADMIN (permissions: ['reports'] only)
 * - ADMIN_HR
 * - CLIENT A (modules: ['CMS', 'HRM'])
 * - CLIENT B (modules: ['CMS'] only)
 * - EMPLOYEE A (under Client A)
 * - EMPLOYEE B (under Client B)
 * - INTERNAL_NO_EMP_USER (role EMPLOYEE without Employee profile row)
 */
function createSyntheticEnv() {
  const ids = {
    clientA: '65a000000000000000000a01',
    clientB: '65a000000000000000000b01',
    empA: '65a00000000000000000e0a1',
    empB: '65a00000000000000000e0b1',
    docA: '65a00000000000000000d0a1',
    docB: '65a00000000000000000d0b1',
    periodA: '65a00000000000000000p0a1',
    periodB: '65a00000000000000000p0b1',
    payslipA: '65a00000000000000000s0a1',
    payslipB: '65a00000000000000000s0b1',
    leaveA: '65a00000000000000000l0a1',
    leaveB: '65a00000000000000000l0b1',
    adminInv1: '65a00000000000000000a111',
  };

  const state = {
    users: [
      { id: 'u_super', email: 'super@synth.test', role: { name: 'SUPER_ADMIN', displayName: 'Super Admin' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, employeeProfile: { employeeId: 'GI-EMP-000001', fullName: 'Super Synth' } },
      { id: 'u_admin', email: 'admin@synth.test', role: { name: 'ADMIN', displayName: 'Admin' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, employeeProfile: { employeeId: 'GI-EMP-000002', fullName: 'Admin Synth' } },
      { id: 'u_del_admin', email: 'deladmin@synth.test', role: { name: 'ADMIN', displayName: 'Delegated Admin' }, isActive: true, isSuspended: false, isDelegated: true, delegatedPermissions: JSON.stringify(['reports']), employeeProfile: { employeeId: 'GI-EMP-000003', fullName: 'Delegated Synth' } },
      { id: 'u_hr', email: 'hr@synth.test', role: { name: 'ADMIN_HR', displayName: 'HR' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, employeeProfile: { employeeId: 'GI-EMP-000004', fullName: 'HR Synth' } },
      { id: 'u_clientA', email: 'clientA@synth.test', role: { name: 'CLIENT', displayName: 'Client' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, clientProfile: { id: ids.clientA, clientId: 'CLI-SYNTH-A', companyName: 'Synth Alpha Pvt Ltd', assignedModules: ['CMS', 'HRM'] }, employeeProfile: null },
      { id: 'u_clientB', email: 'clientB@synth.test', role: { name: 'CLIENT', displayName: 'Client' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, clientProfile: { id: ids.clientB, clientId: 'CLI-SYNTH-B', companyName: 'Synth Beta LLP', assignedModules: ['CMS'] }, employeeProfile: null },
      { id: 'u_empA', email: 'empA@synth.test', role: { name: 'EMPLOYEE', displayName: 'Employee' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, employeeProfile: { id: ids.empA, employeeId: 'EMP-SYNA-001', fullName: 'Alice Synth', clientId: ids.clientA, client: { id: ids.clientA, clientId: 'CLI-SYNTH-A', assignedModules: ['CMS', 'HRM'] } } },
      { id: 'u_empB', email: 'empB@synth.test', role: { name: 'EMPLOYEE', displayName: 'Employee' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, employeeProfile: { id: ids.empB, employeeId: 'EMP-SYNB-001', fullName: 'Bob Synth', clientId: ids.clientB, client: { id: ids.clientB, clientId: 'CLI-SYNTH-B', assignedModules: ['CMS'] } } },
      { id: 'u_no_emp', email: 'noemp@synth.test', role: { name: 'EMPLOYEE', displayName: 'Employee' }, isActive: true, isSuspended: false, isDelegated: false, delegatedPermissions: null, employeeProfile: null },
    ],
    sessions: [
      { sessionToken: 'jti_super', userId: 'u_super', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_admin', userId: 'u_admin', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_del_admin', userId: 'u_del_admin', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_hr', userId: 'u_hr', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_clientA', userId: 'u_clientA', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_clientB', userId: 'u_clientB', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_empA', userId: 'u_empA', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_empB', userId: 'u_empB', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_no_emp', userId: 'u_no_emp', isValid: true, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_revoked', userId: 'u_empA', isValid: false, expiresAt: new Date(Date.now() + 86400_000) },
      { sessionToken: 'jti_expired', userId: 'u_empA', isValid: true, expiresAt: new Date(Date.now() - 10_000) },
    ],
    clients: [
      { id: ids.clientA, clientId: 'CLI-SYNTH-A', companyName: 'Synth Alpha Pvt Ltd', contactPerson: 'Alpha Lead', mobile: '9000000001', email: 'clientA@synth.test', userId: 'u_clientA', status: 'ACTIVE', assignedModules: ['CMS', 'HRM'], subscriptionPlan: 'GROWTH', tags: '[]', canBlockEmployees: true },
      { id: ids.clientB, clientId: 'CLI-SYNTH-B', companyName: 'Synth Beta LLP', contactPerson: 'Beta Lead', mobile: '9000000002', email: 'clientB@synth.test', userId: 'u_clientB', status: 'ACTIVE', assignedModules: ['CMS'], subscriptionPlan: 'STANDARD', tags: '[]', canBlockEmployees: true },
    ],
    employees: [
      { id: ids.empA, employeeId: 'EMP-SYNA-001', userId: 'u_empA', clientId: ids.clientA, fullName: 'Alice Synth', designation: 'Engineer', status: 'ACTIVE', isBlocked: false, panNumber: 'ABCDE1234F', panMasked: 'ABCDE****F', aadhaarMasked: 'XXXX-XXXX-1111', leaveRequests: [], attendanceRecords: [], blockHistories: [], documents: [], salaryAssignments: [], reportingManagerId: null },
      { id: ids.empB, employeeId: 'EMP-SYNB-001', userId: 'u_empB', clientId: ids.clientB, fullName: 'Bob Synth', designation: 'Analyst', status: 'ACTIVE', isBlocked: false, panNumber: 'XYZAB5678K', panMasked: 'XYZAB****K', aadhaarMasked: 'XXXX-XXXX-2222', leaveRequests: [], attendanceRecords: [], blockHistories: [], documents: [], salaryAssignments: [], reportingManagerId: null },
    ],
    documents: [
      { id: ids.docA, documentId: 'DOC-A-1', employeeId: ids.empA, documentType: 'PAN', title: 'Alice PAN', fileStoragePath: '/vault/a.pdf', mimeType: 'application/pdf', verificationStatus: 'VERIFIED', employee: null },
      { id: ids.docB, documentId: 'DOC-B-1', employeeId: ids.empB, documentType: 'PAN', title: 'Bob PAN', fileStoragePath: '/vault/b.pdf', mimeType: 'application/pdf', verificationStatus: 'VERIFIED', employee: null },
    ],
    payrollPeriods: [
      { id: ids.periodA, periodCode: 'PAY-CLIA-2026-04', clientId: ids.clientA, month: 4, year: 2026, status: 'PENDING_REVIEW', totalEmployees: 1, totalGross: 80000, totalDeductions: 2000, totalNet: 78000, payrollRecords: [], approvals: [], exceptions: [] },
      { id: ids.periodB, periodCode: 'PAY-CLIB-2026-04', clientId: ids.clientB, month: 4, year: 2026, status: 'PENDING_REVIEW', totalEmployees: 1, totalGross: 60000, totalDeductions: 1800, totalNet: 58200, payrollRecords: [], approvals: [], exceptions: [] },
    ],
    payslips: [
      { id: ids.payslipA, payslipNumber: 'PSL-A-1', employeeId: ids.empA, periodCode: 'PAY-CLIA-2026-04', netSalary: 78000 },
      { id: ids.payslipB, payslipNumber: 'PSL-B-1', employeeId: ids.empB, periodCode: 'PAY-CLIB-2026-04', netSalary: 58200 },
    ],
    leaveRequests: [
      { id: ids.leaveA, employeeId: ids.empA, leaveType: 'CASUAL', startDate: '2026-05-10', endDate: '2026-05-11', totalDays: 2, status: 'PENDING' },
      { id: ids.leaveB, employeeId: ids.empB, leaveType: 'SICK', startDate: '2026-05-12', endDate: '2026-05-12', totalDays: 1, status: 'APPROVED' },
    ],
    leaveBalances: [
      { employeeId: ids.empA, year: 2026, allocated: 12, used: 1, pending: 2, balance: 9, policy: { annualQuota: 12, leaveType: { id: 'lt_cl', code: 'CASUAL', name: 'Casual Leave' } } },
      { employeeId: ids.empB, year: 2026, allocated: 12, used: 4, pending: 0, balance: 8, policy: { annualQuota: 12, leaveType: { id: 'lt_cl', code: 'CASUAL', name: 'Casual Leave' } } },
    ],
    appraisals: [
      { id: 'apr_a', employeeId: ids.empA, clientId: ids.clientA, employeeName: 'Alice Synth', rating: 4.5, incrementPercent: 12, bonusAmount: 25000, status: 'APPROVED' },
      { id: 'apr_b', employeeId: ids.empB, clientId: ids.clientB, employeeName: 'Bob Synth', rating: 3.8, incrementPercent: 8, bonusAmount: 10000, status: 'PENDING' },
    ],
    adminInvitations: [
      { id: ids.adminInv1, token: 'adm_inv_synth_1', name: 'Invited Admin', email: 'invadmin@synth.test', role: 'ADMIN_HR', permissions: JSON.stringify(['hrm-employees']), status: 'PENDING', inviterAdminId: 'u_super', createdAt: new Date(), updatedAt: new Date() },
    ],
    systemSettings: {
      [`DOC_BLOB_${ids.docA}`]: { key: `DOC_BLOB_${ids.docA}`, value: JSON.stringify({ fileName: 'alice_pan.pdf', mimeType: 'application/pdf', contentBase64: Buffer.from('%PDF-1.4\n%alice').toString('base64') }) },
      [`DOC_BLOB_${ids.docB}`]: { key: `DOC_BLOB_${ids.docB}`, value: JSON.stringify({ fileName: 'bob_pan.pdf', mimeType: 'application/pdf', contentBase64: Buffer.from('%PDF-1.4\n%bob').toString('base64') }) },
    },
    hrmConfig: { id: 'cfg_global', clientId: null, lopPolicy: 'WORKING_DAYS', workingDaysPerMonth: 26, overtimeRatePerHour: 250, overtimeMultiplier: 1.5, tdsEnabled: true, pfEnabled: true, esiEnabled: true, ptEnabled: true, updatedBy: null },
  };

  for (const d of state.documents) {
    d.employee = state.employees.find((e) => e.id === d.employeeId);
  }
  for (const e of state.employees) {
    e.client = state.clients.find((c) => c.id === e.clientId);
  }

  function matchOr(item, orArr, mapKey = (k, v) => item[k] === v) {
    return orArr.some((cond) => Object.entries(cond).every(([k, v]) => mapKey(k, v)));
  }

  const prisma = {
    user: {
      findUnique: async ({ where }) => {
        const u = state.users.find((x) => x.id === where?.id || x.email === where?.email);
        if (!u) return null;
        return { ...u };
      },
      findFirst: async ({ where }) => state.users.find((x) => (where?.id ? x.id === where.id : true)) || null,
      update: async ({ where, data }) => {
        const u = state.users.find((x) => x.id === where.id);
        if (u) Object.assign(u, data);
        return u;
      },
    },
    activeUserSession: {
      findUnique: async ({ where }) => state.sessions.find((s) => s.sessionToken === where?.sessionToken) || null,
      updateMany: async () => ({ count: 0 }),
    },
    client: {
      findFirst: async ({ where }) => {
        if (!where) return state.clients[0];
        if (where.OR) {
          return state.clients.find((c) => matchOr(c, where.OR)) || null;
        }
        return state.clients.find((c) => (!where.id || c.id === where.id) && (!where.clientId || c.clientId === where.clientId) && (!where.userId || c.userId === where.userId)) || null;
      },
      findUnique: async ({ where }) => state.clients.find((c) => c.id === where?.id || c.clientId === where?.clientId) || null,
      findMany: async ({ where = {} } = {}) => {
        if (where.OR) {
          return state.clients.filter((c) => matchOr(c, where.OR)).map((c) => ({ ...c, _count: { employees: state.employees.filter((e) => e.clientId === c.id).length } }));
        }
        return state.clients.map((c) => ({ ...c, _count: { employees: state.employees.filter((e) => e.clientId === c.id).length } }));
      },
    },
    employee: {
      findFirst: async ({ where }) => {
        if (!where) return null;
        if (where.OR) {
          return state.employees.find((e) => matchOr(e, where.OR)) || null;
        }
        return state.employees.find((e) => (!where.id || e.id === where.id) && (!where.employeeId || e.employeeId === where.employeeId) && (!where.userId || e.userId === where.userId)) || null;
      },
      findUnique: async ({ where }) => state.employees.find((e) => e.id === where?.id || e.employeeId === where?.employeeId) || null,
      update: async ({ where, data }) => {
        const e = state.employees.find((x) => x.id === where.id);
        if (!e) throw new Error('Not found');
        Object.assign(e, data);
        return e;
      },
    },
    employeeBlockHistory: {
      create: async ({ data }) => ({ id: 'bh_1', ...data }),
    },
    employeeDocument: {
      findFirst: async ({ where }) => {
        if (where?.OR) return state.documents.find((d) => matchOr(d, where.OR)) || null;
        if (where?.AND) {
          return state.documents.find((d) =>
            where.AND.every((part) => (part.OR ? matchOr(d, part.OR) : Object.entries(part).every(([k, v]) => d[k] === v)))
          ) || null;
        }
        return state.documents[0];
      },
      findMany: async ({ where }) => state.documents.filter((d) => !where?.employeeId || d.employeeId === where.employeeId),
    },
    payrollPeriod: {
      findUnique: async ({ where }) => state.payrollPeriods.find((p) => p.id === where?.id || p.periodCode === where?.periodCode) || null,
      findFirst: async ({ where }) => state.payrollPeriods.find((p) => !where?.clientId || p.clientId === where.clientId) || null,
    },
    payrollAdjustment: {
      create: async ({ data }) => ({ id: 'adj_1', ...data }),
    },
    leaveRequest: {
      findUnique: async ({ where }) => {
        const lr = state.leaveRequests.find((l) => l.id === where?.id);
        if (!lr) return null;
        return { ...lr, employee: state.employees.find((e) => e.id === lr.employeeId) };
      },
    },
    adminInvitation: {
      findUnique: async ({ where }) => state.adminInvitations.find((a) => a.id === where?.id || a.token === where?.token) || null,
      update: async ({ where, data }) => {
        const inv = state.adminInvitations.find((a) => a.id === where.id);
        if (inv) Object.assign(inv, data);
        return inv;
      },
    },
    systemSetting: {
      findUnique: async ({ where }) => state.systemSettings[where?.key] || null,
      findMany: async () => [],
      upsert: async () => ({}),
    },
    hrmConfiguration: {
      findFirst: async ({ where }) => (!where?.clientId || state.hrmConfig.clientId === where.clientId ? state.hrmConfig : null),
      upsert: async ({ update }) => Object.assign(state.hrmConfig, update),
      create: async ({ data }) => ({ ...state.hrmConfig, ...data }),
    },
    hrRequest: {
      findMany: async ({ where = {} } = {}) => [],
    },
    helpdeskTicket: { findMany: async () => [] },
    payrollRecord: { findMany: async () => [] },
    attendance: { findMany: async () => [] },
    auditLog: { findMany: async () => [], create: async () => ({}) },
    $runCommandRaw: async () => ({ cursor: { firstBatch: [] } }),
  };

  function makeToken(userId, jti, role, empId) {
    return jwt.sign({ userId, email: `${userId}@synth.test`, role, employeeId: empId || 'NONE', jti }, TEST_JWT_SECRET, { expiresIn: '1h' });
  }

  const tokens = {
    superAdmin: makeToken('u_super', 'jti_super', 'SUPER_ADMIN'),
    admin: makeToken('u_admin', 'jti_admin', 'ADMIN'),
    delegatedAdmin: makeToken('u_del_admin', 'jti_del_admin', 'ADMIN'),
    adminHr: makeToken('u_hr', 'jti_hr', 'ADMIN_HR'),
    clientA: makeToken('u_clientA', 'jti_clientA', 'CLIENT'),
    clientB: makeToken('u_clientB', 'jti_clientB', 'CLIENT'),
    empA: makeToken('u_empA', 'jti_empA', 'EMPLOYEE', 'EMP-SYNA-001'),
    empB: makeToken('u_empB', 'jti_empB', 'EMPLOYEE', 'EMP-SYNB-001'),
    noEmp: makeToken('u_no_emp', 'jti_no_emp', 'EMPLOYEE', 'MISSING'),
    revokedSession: makeToken('u_empA', 'jti_revoked', 'EMPLOYEE', 'EMP-SYNA-001'),
    expiredSession: makeToken('u_empA', 'jti_expired', 'EMPLOYEE', 'EMP-SYNA-001'),
    deletedSession: makeToken('u_empA', 'jti_deleted_not_in_db', 'EMPLOYEE', 'EMP-SYNA-001'),
    legacyNoJti: jwt.sign({ userId: 'u_empA', email: 'empA@synth.test', role: 'EMPLOYEE', employeeId: 'EMP-SYNA-001' }, TEST_JWT_SECRET, { expiresIn: '1h' }),
  };

  const prismaLib = loadTsModule('src/lib/prisma.ts', { '@prisma/client': { PrismaClient: class {} } });
  prismaLib.prisma = prisma;
  const prismaMockMod = { ...prismaLib, prisma };

  const auditMock = {
    logAuditEvent: async () => {},
    maskPAN: (p) => (p ? p.slice(0, 5) + '****' + p.slice(-1) : null),
  };

  const authMod = loadTsModule('src/lib/auth.ts', {
    'next/server': nextServerMock,
    'next/headers': { cookies: () => ({ get: () => undefined }) },
    '@/lib/prisma': prismaMockMod,
    'src/lib/prisma': prismaMockMod,
  });

  const baseMocks = {
    'next/server': nextServerMock,
    '@/lib/prisma': prismaMockMod,
    'src/lib/prisma': prismaMockMod,
    '@/lib/auth': authMod,
    'src/lib/auth': authMod,
    '@/lib/audit': auditMock,
    'src/lib/audit': auditMock,
    '@/lib/notifications': { sendNotification: async () => {}, sendMultiNotifications: async () => {}, notifyLeaveReviewed: async () => {} },
    '@/lib/services/ems-service': { archiveEmployee: async () => {} },
    '@/services/hrm/payroll.service': {
      getPayrollPeriods: async (clientId) => state.payrollPeriods.filter((p) => !clientId || p.clientId === clientId),
      getPayrollPeriodDetail: async (id, clientId) => {
        const p = state.payrollPeriods.find((x) => x.id === id);
        if (!p) return null;
        if (clientId && p.clientId !== clientId) return null;
        return p;
      },
      approvePayrollPeriod: async () => ({ id: ids.periodA, status: 'APPROVED' }),
      finalizePayrollPeriod: async () => ({ id: ids.periodA, status: 'FINALIZED', recordsCount: 1, totalNetPay: 78000, clientId: ids.clientA }),
      getPayslips: async ({ employeeId, tenantClientId }) =>
        state.payslips.filter((s) => {
          const emp = state.employees.find((e) => e.id === s.employeeId);
          if (employeeId && s.employeeId !== employeeId) return false;
          if (tenantClientId && emp?.clientId !== tenantClientId) return false;
          return true;
        }),
    },
    '@/services/hrm/performance.service': {
      getPmsAppraisals: async ({ employeeId, clientId }) =>
        state.appraisals.filter((a) => (!employeeId || a.employeeId === employeeId) && (!clientId || a.clientId === clientId)),
      createPmsAppraisal: async (d) => d,
    },
    '@/services/hrm/leave.service': {
      getLeaveTypes: async () => [],
      getLeaveApplications: async ({ employeeId, clientId }) =>
        state.leaveRequests.filter((l) => {
          const emp = state.employees.find((e) => e.id === l.employeeId);
          if (employeeId && l.employeeId !== employeeId) return false;
          if (clientId && emp?.clientId !== clientId) return false;
          return true;
        }),
      getEmployeeLeaveBalances: async (empId) => state.leaveBalances.filter((b) => b.employeeId === empId),
      applyLeaveApplication: async (d) => d,
    },
    '@/services/hrm/config.service': {
      getHrmConfiguration: async () => state.hrmConfig,
      updateHrmConfiguration: async (d) => Object.assign(state.hrmConfig, d),
    },
    '@/lib/work-policy': {
      getEffectiveWorkPolicy: async () => ({ workStartTime: '09:30' }),
      saveWorkPolicyOverride: async () => ({}),
    },
  };

  return { state, ids, tokens, authMod, baseMocks };
}

test('Session validation: accepts valid jti, rejects revoked and expired sessions', async () => {
  const { tokens, authMod } = createSyntheticEnv();

  const valid = await authMod.getSessionUser(makeReq({ token: tokens.empA }));
  assert.equal(valid?.id, 'u_empA');

  const revoked = await authMod.getSessionUser(makeReq({ token: tokens.revokedSession }));
  assert.equal(revoked, null);

  const expired = await authMod.getSessionUser(makeReq({ token: tokens.expiredSession }));
  assert.equal(expired, null);
});

test('Employee Isolation (verified passing controls): blocks BOLA across profile, payslips, docs, leave self-approval', async () => {
  const { ids, tokens, baseMocks } = createSyntheticEnv();

  const empDetailRoute = loadTsModule('src/app/api/employees/[id]/route.ts', baseMocks);
  const resProfile = await empDetailRoute.GET(makeReq({ token: tokens.empA }), { params: { id: ids.empB } });
  assert.equal(resProfile.status, 403);

  const payslipsRoute = loadTsModule('src/app/api/hrm/payroll/payslips/route.ts', baseMocks);
  const resPayslip = await payslipsRoute.GET(
    makeReq({ url: `http://localhost:3000/api/hrm/payroll/payslips?employeeId=${ids.empB}`, token: tokens.empA })
  );
  assert.equal(resPayslip.status, 403);

  const docsRoute = loadTsModule('src/app/api/employees/[id]/documents/route.ts', baseMocks);
  const resDocs = await docsRoute.GET(makeReq({ token: tokens.empA }), { params: { id: ids.empB } });
  assert.equal(resDocs.status, 403);

  const downloadRoute = loadTsModule('src/app/api/documents/download/[id]/route.ts', baseMocks);
  const resDownload = await downloadRoute.GET(makeReq({ url: `http://localhost:3000/api/documents/download/${ids.docB}`, token: tokens.empA }), { params: { id: ids.docB } });
  assert.equal(resDownload.status, 403);

  const leaveReviewRoute = loadTsModule('src/app/api/leave/[id]/review/route.ts', baseMocks);
  const resSelfApprove = await leaveReviewRoute.POST(
    makeReq({ method: 'POST', token: tokens.empA, body: { status: 'APPROVED' } }),
    { params: { id: ids.leaveA } }
  );
  assert.equal(resSelfApprove.status, 403);
});

test('Client Isolation & Module Enforcement: blocks cross-tenant client, employee, payroll, docs, global policy & audit logs', async () => {
  const { ids, tokens, baseMocks } = createSyntheticEnv();

  const clientDetailRoute = loadTsModule('src/app/api/clients/[id]/route.ts', baseMocks);
  const resOtherClient = await clientDetailRoute.GET(makeReq({ token: tokens.clientA }), { params: { id: ids.clientB } });
  assert.equal(resOtherClient.status, 403);

  const empDetailRoute = loadTsModule('src/app/api/employees/[id]/route.ts', baseMocks);
  const resOtherEmp = await empDetailRoute.GET(makeReq({ token: tokens.clientA }), { params: { id: ids.empB } });
  assert.equal(resOtherEmp.status, 403);

  const downloadRoute = loadTsModule('src/app/api/documents/download/[id]/route.ts', baseMocks);
  const resOtherDoc = await downloadRoute.GET(makeReq({ url: `http://localhost:3000/api/documents/download/${ids.docB}`, token: tokens.clientA }), { params: { id: ids.docB } });
  assert.equal(resOtherDoc.status, 403);

  const payrollDetailRoute = loadTsModule('src/app/api/hrm/payroll/periods/[id]/route.ts', baseMocks);
  const resOtherPeriod = await payrollDetailRoute.GET(makeReq({ token: tokens.clientA }), { params: { id: ids.periodB } });
  assert.equal(resOtherPeriod.status, 404);

  const payrollApproveRoute = loadTsModule('src/app/api/hrm/payroll/approve/route.ts', baseMocks);
  const resApproveOther = await payrollApproveRoute.POST(
    makeReq({ method: 'POST', token: tokens.clientA, body: { periodId: ids.periodB } })
  );
  assert.equal(resApproveOther.status, 403);

  const policyRoute = loadTsModule('src/app/api/attendance/policy/route.ts', baseMocks);
  const resGlobalPolicy = await policyRoute.POST(
    makeReq({ method: 'POST', token: tokens.clientA, body: { targetType: 'GLOBAL', policy: { graceMinutes: 60 } } })
  );
  assert.equal(resGlobalPolicy.status, 403);

  const adminAnalyticsRoute = loadTsModule('src/app/api/hrm/admin-analytics/route.ts', baseMocks);
  const resAnalytics = await adminAnalyticsRoute.GET(makeReq({ token: tokens.clientA }));
  assert.equal(resAnalytics.status, 403);

  // Client B has only ['CMS'] -> HRM routes must return 403
  const payrollPeriodsRoute = loadTsModule('src/app/api/hrm/payroll/periods/route.ts', baseMocks);
  const resModuleBlocked = await payrollPeriodsRoute.GET(makeReq({ token: tokens.clientB }));
  assert.equal(resModuleBlocked.status, 403);
});

test('Admin Role & Delegated Permission Boundaries (verified controls)', async () => {
  const { tokens, baseMocks } = createSyntheticEnv();

  const adminInvRoute = loadTsModule('src/app/api/admin/invitations/route.ts', baseMocks);
  // ADMIN_HR cannot create admin invitations
  const resHrInvite = await adminInvRoute.POST(
    makeReq({ method: 'POST', token: tokens.adminHr, body: { name: 'Test', email: 't@synth.test', role: 'ADMIN' } })
  );
  assert.equal(resHrInvite.status, 403);

  // ADMIN (non-SUPER_ADMIN) cannot invite SUPER_ADMIN
  const resEscalateCreate = await adminInvRoute.POST(
    makeReq({ method: 'POST', token: tokens.admin, body: { name: 'Super2', email: 's2@synth.test', role: 'SUPER_ADMIN' } })
  );
  assert.equal(resEscalateCreate.status, 403);

  // Delegated ADMIN with ['reports'] only cannot read payroll periods
  const periodsRoute = loadTsModule('src/app/api/hrm/payroll/periods/route.ts', baseMocks);
  const resDelPayroll = await periodsRoute.GET(makeReq({ token: tokens.delegatedAdmin }));
  assert.equal(resDelPayroll.status, 403);
});

/* ============================================================================
 * REMAINING DEFECT PROBES DISCOVERED DURING INDEPENDENT VERIFICATION AUDIT
 * These assertions define secure expected behavior; failing tests document
 * real unpatched production defects found in source handlers.
 * ============================================================================ */

test('[AUDIT FINDING P0-SEC-01] Deleted or missing-jti session tokens must be rejected by getSessionUser', async () => {
  const { tokens, authMod } = createSyntheticEnv();
  const deletedSessUser = await authMod.getSessionUser(makeReq({ token: tokens.deletedSession }));
  assert.equal(deletedSessUser, null, 'Deleted ActiveUserSession row must invalidate JWT');

  const noJtiUser = await authMod.getSessionUser(makeReq({ token: tokens.legacyNoJti }));
  assert.equal(noJtiUser, null, 'JWT lacking revocable jti claim must not bypass session table validation');
});

test('[AUDIT FINDING P0-SEC-02] Employee A must not read global or other-tenant PMS salary appraisals via GET /api/hrm/pms/appraisals', async () => {
  const { ids, tokens, baseMocks } = createSyntheticEnv();
  const pmsRoute = loadTsModule('src/app/api/hrm/pms/appraisals/route.ts', baseMocks);
  const res = await pmsRoute.GET(
    makeReq({ url: `http://localhost:3000/api/hrm/pms/appraisals?employeeId=${ids.empB}`, token: tokens.empA })
  );
  const data = await res.json();
  assert.equal(res.status, 403, `Expected 403 for EMPLOYEE querying appraisals of Emp B, got ${res.status} with ${JSON.stringify(data)}`);
});

test('[AUDIT FINDING P0-SEC-03] EMPLOYEE user lacking linked Employee row must not dump all clients via GET /api/clients', async () => {
  const { tokens, baseMocks } = createSyntheticEnv();
  const clientsRoute = loadTsModule('src/app/api/clients/route.ts', baseMocks);
  const res = await clientsRoute.GET(makeReq({ url: 'http://localhost:3000/api/clients', token: tokens.noEmp }));
  const data = await res.json();
  const leakedCount = Array.isArray(data?.clients) ? data.clients.length : 0;
  assert.ok(res.status === 403 || leakedCount === 0, `Expected 403 or 0 clients, got status=${res.status}, clients=${leakedCount}`);
});

test('[AUDIT FINDING P0-SEC-04] Client A must not retrieve Client B employee leave balance via GET /api/hrm/leaves?employeeId=', async () => {
  const { ids, tokens, baseMocks } = createSyntheticEnv();
  const leavesRoute = loadTsModule('src/app/api/hrm/leaves/route.ts', baseMocks);
  const res = await leavesRoute.GET(
    makeReq({ url: `http://localhost:3000/api/hrm/leaves?employeeId=${ids.empB}`, token: tokens.clientA })
  );
  const data = await res.json();
  assert.ok(
    res.status === 403 || (Array.isArray(data?.balances) && data.balances.length === 0),
    `Expected 403 or empty balances for cross-tenant employeeId, got status=${res.status}, balances=${JSON.stringify(data?.balances)}`
  );
});

test('[AUDIT FINDING P0-SEC-05] Unauthorized delegated admin must not mutate Employee.isBlocked before 403 on /employees/[id]/block', async () => {
  const { state, ids, tokens, baseMocks } = createSyntheticEnv();
  const blockRoute = loadTsModule('src/app/api/employees/[id]/block/route.ts', baseMocks);
  const res = await blockRoute.POST(
    makeReq({ method: 'POST', token: tokens.delegatedAdmin, body: { reason: 'Unauthorized attempt' } }),
    { params: { id: ids.empA } }
  );
  assert.equal(res.status, 403);
  const empAfter = state.employees.find((e) => e.id === ids.empA);
  assert.equal(empAfter.isBlocked, false, 'Employee record must NOT be mutated in DB before permission check!');
});

test('[AUDIT FINDING P1-SEC-06] Delegated admin must not escalate admin invitation to SUPER_ADMIN via PATCH /api/admin/invitations/[id]', async () => {
  const { ids, tokens, baseMocks } = createSyntheticEnv();
  const invByIdRoute = loadTsModule('src/app/api/admin/invitations/[id]/route.ts', baseMocks);
  const res = await invByIdRoute.PATCH(
    makeReq({ method: 'PATCH', token: tokens.delegatedAdmin, body: { role: 'SUPER_ADMIN', action: 'REGENERATE_TOKEN' } }),
    { params: { id: ids.adminInv1 } }
  );
  assert.equal(res.status, 403, `Expected 403 blocking delegated admin from escalating invite to SUPER_ADMIN, got ${res.status}`);
});

test('[AUDIT FINDING P1-SEC-07] Delegated admin without hrm-configuration must not overwrite global HRM config via POST /api/hrm/config', async () => {
  const { tokens, baseMocks } = createSyntheticEnv();
  const configRoute = loadTsModule('src/app/api/hrm/config/route.ts', baseMocks);
  const res = await configRoute.POST(
    makeReq({ method: 'POST', token: tokens.delegatedAdmin, body: { lopPolicy: 'CALENDAR_DAYS' } })
  );
  assert.equal(res.status, 403, `Expected 403 for delegated admin modifying global HRM policy, got ${res.status}`);
});
