import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function loadTsModule(relPath, mocks = {}) {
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
          return loadTsModule(targetRel + ext, mocks);
        }
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const resolvedAbs = path.resolve(dir, specifier);
      const targetRel = path.relative(ROOT, resolvedAbs).replace(/\\/g, '/');
      if (mocks[targetRel]) return mocks[targetRel];
      for (const ext of ['.ts', '.tsx', '.js']) {
        if (fs.existsSync(resolvedAbs + ext)) {
          return loadTsModule(targetRel + ext, mocks);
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

function createPayrollSyntheticDb({ lopPolicy = 'WORKING_DAYS', workingDaysPerMonth = 26, month = 1, year = 2026 } = {}) {
  let seq = 1;
  const oid = (prefix) => `65b000000000000000${String(seq++).padStart(6, '0')}`;

  const clientAId = '65b100000000000000000001';
  const emp1Id = '65b200000000000000000001'; // High earner with attendance + LOP + Bonus + Loan + Reimb + TDS
  const emp2Id = '65b200000000000000000002'; // Zero attendance -> HOLD
  const structId = '65b300000000000000000001';

  const periodCode = `PAY-${clientAId.slice(-6).toUpperCase()}-${year}-${String(month).padStart(2, '0')}`;

  // Build weekdays in month/year: attend weekdays except 9th (ABSENT), 10th (ON_LEAVE paid), 6th (2h OT) -> LOP = 1 day!
  const attEmp1 = [];
  const daysInMonth = new Date(year, month, 0).getDate();
  const mStr = String(month).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month - 1, d);
    const dow = dt.getDay();
    if (dow === 0 || dow === 6) continue;
    const dateStr = `${year}-${mStr}-${String(d).padStart(2, '0')}`;
    if (d === 9) {
      attEmp1.push({ id: oid('att'), employeeId: emp1Id, date: dateStr, status: 'ABSENT', overtimeMinutes: 0 });
    } else if (d === 10) {
      attEmp1.push({ id: oid('att'), employeeId: emp1Id, date: dateStr, status: 'ON_LEAVE', overtimeMinutes: 0 });
    } else if (d === 6) {
      attEmp1.push({ id: oid('att'), employeeId: emp1Id, date: dateStr, status: 'PRESENT', overtimeMinutes: 120 }); // 2 hrs OT
    } else {
      attEmp1.push({ id: oid('att'), employeeId: emp1Id, date: dateStr, status: 'PRESENT', overtimeMinutes: 0 });
    }
  }

  const dbState = {
    hrmConfig: {
      id: 'cfg_1',
      clientId: clientAId,
      lopPolicy,
      workingDaysPerMonth,
      overtimeRatePerHour: 250,
      overtimeMultiplier: 1.5,
      requireAdminSignoffForPayroll: true,
      tdsEnabled: true,
      pfEnabled: true,
      esiEnabled: true,
      ptEnabled: true,
    },
    employees: [
      {
        id: emp1Id,
        employeeId: 'EMP-SYNA-001',
        fullName: 'Alice Payroll',
        clientId: clientAId,
        status: 'ACTIVE',
        ptState: 'Maharashtra',
        panNumber: 'ABCDE1234F',
        panMasked: 'ABCDE****F',
        bankAccount: '1234567890',
        bankIfsc: 'HDFC0001234',
        joiningDate: new Date('2025-01-01'),
      },
      {
        id: emp2Id,
        employeeId: 'EMP-SYNA-002',
        fullName: 'Zero Punch',
        clientId: clientAId,
        status: 'ACTIVE',
        ptState: 'Maharashtra',
        panNumber: 'FGHIJ5678L',
        panMasked: 'FGHIJ****L',
        bankAccount: '9998887776',
        bankIfsc: 'ICIC0000111',
        joiningDate: new Date('2025-01-01'),
      },
    ],
    salaryComponents: [
      { id: 'c_basic', code: 'BASIC', name: 'Basic Salary', type: 'EARNING', calculationType: 'PERCENTAGE', percentageValue: 50, isActive: true, calculationPriority: 1 },
      { id: 'c_hra', code: 'HRA', name: 'House Rent Allowance', type: 'EARNING', calculationType: 'PERCENTAGE', percentageValue: 40, isActive: true, calculationPriority: 2 },
      { id: 'c_spec', code: 'SPECIAL_ALLOWANCE', name: 'Special Allowance', type: 'EARNING', calculationType: 'FORMULA', percentageValue: null, isActive: true, calculationPriority: 3 },
    ],
    salaryStructures: [
      {
        id: structId,
        code: 'STR-EXEC',
        name: 'Executive',
        isActive: true,
        components: [],
      },
    ],
    salaryAssignments: [
      { id: 'asg_1', employeeId: emp1Id, structureId: structId, annualCtc: 1800000, monthlyCtc: 150000, effectiveFrom: new Date('2025-01-01'), effectiveTo: null, version: 1, isCurrent: true, bankAccount: '1234567890', bankIfsc: 'HDFC0001234', createdAt: new Date() },
      { id: 'asg_2', employeeId: emp2Id, structureId: structId, annualCtc: 360000, monthlyCtc: 30000, effectiveFrom: new Date('2025-01-01'), effectiveTo: null, version: 1, isCurrent: true, bankAccount: '9998887776', bankIfsc: 'ICIC0000111', createdAt: new Date() },
    ],
    statutoryRules: [
      { id: 'r_pf', ruleType: 'PF', state: 'ALL', isActive: true, employeeRate: 12, employerRate: 12, threshold: 0, ceiling: 15000, rateType: 'PERCENTAGE', effectiveFrom: new Date('2020-01-01'), effectiveTo: null, version: 1, clientId: null },
      { id: 'r_esi', ruleType: 'ESI', state: 'ALL', isActive: true, employeeRate: 0.75, employerRate: 3.25, threshold: 21000, ceiling: 21000, rateType: 'PERCENTAGE', effectiveFrom: new Date('2020-01-01'), effectiveTo: null, version: 1, clientId: null },
      { id: 'r_tds', ruleType: 'TDS', state: 'ALL', isActive: true, employeeRate: 5, employerRate: 0, threshold: 50000, ceiling: null, rateType: 'PERCENTAGE', effectiveFrom: new Date('2020-01-01'), effectiveTo: null, version: 1, clientId: null },
      { id: 'r_pt', ruleType: 'PT', state: 'Maharashtra', isActive: true, employeeRate: 200, employerRate: 0, threshold: 10000, ceiling: null, rateType: 'SLAB', slabConfigJson: JSON.stringify([{ min: 0, max: 10000, pt: 0 }, { min: 10001, max: 999999999, pt: 200, febPt: 300 }]), effectiveFrom: new Date('2020-01-01'), effectiveTo: null, version: 1, clientId: null },
    ],
    attendance: [...attEmp1],
    leaveRequests: [
      { id: 'lr_1', employeeId: emp1Id, leaveType: 'CASUAL', startDate: `${year}-${mStr}-10`, endDate: `${year}-${mStr}-10`, totalDays: 1, status: 'APPROVED' },
    ],
    payrollAdjustments: [
      { id: 'adj_bonus', employeeId: emp1Id, effectivePeriodCode: periodCode, category: 'EARNING', type: 'BONUS', reason: 'Q4 Excellence', amount: 10000, status: 'APPROVED' },
      { id: 'adj_unapproved', employeeId: emp1Id, effectivePeriodCode: periodCode, category: 'EARNING', type: 'BONUS', reason: 'Pending Should Ignore', amount: 99999, status: 'PENDING' },
      { id: 'adj_ded', employeeId: emp1Id, effectivePeriodCode: periodCode, category: 'DEDUCTION', type: 'RECOVERY', reason: 'Asset Damage', amount: 1000, status: 'APPROVED' },
    ],
    reimbursementClaims: [
      { id: 'rmb_1', employeeId: emp1Id, amount: 2500, claimDate: new Date(year, month - 1, 15), status: 'APPROVED' },
      { id: 'rmb_future', employeeId: emp1Id, amount: 8888, claimDate: new Date(year, month, 5), status: 'APPROVED' },
    ],
    employeeLoans: [
      { id: 'loan_1', loanNumber: 'LN-0001', employeeId: emp1Id, monthlyEmi: 5000, remainingBalance: 4000, repaidAmount: 6000, status: 'ACTIVE' },
    ],
    payrollPeriods: [],
    payrollRecords: [],
    payslips: [],
    payrollExceptions: [],
    payrollApprovalLogs: [],
  };

  dbState.salaryStructures[0].components = dbState.salaryComponents.map((c, idx) => ({
    id: `sc_${idx}`,
    structureId: structId,
    componentId: c.id,
    defaultAmount: 0,
    component: c,
  }));

  function filterDateRange(dateVal, cond) {
    if (!cond || typeof cond !== 'object') return dateVal === cond;
    const t = new Date(dateVal).getTime();
    if (cond.lte && !(t <= new Date(cond.lte).getTime())) return false;
    if (cond.gte && !(t >= new Date(cond.gte).getTime())) return false;
    return true;
  }

  function hydratePeriod(p) {
    return {
      ...p,
      payrollRecords: dbState.payrollRecords
        .filter((r) => r.periodId === p.id)
        .map((r) => ({
          ...r,
          employee: {
            ...dbState.employees.find((e) => e.id === r.employeeId),
            salaryAssignments: dbState.salaryAssignments.filter((a) => a.employeeId === r.employeeId && a.isCurrent),
          },
        })),
      approvals: dbState.payrollApprovalLogs.filter((l) => l.periodId === p.id),
      exceptions: dbState.payrollExceptions.filter((e) => e.periodId === p.id).map((e) => ({
        ...e,
        employee: dbState.employees.find((emp) => emp.id === e.employeeId),
      })),
    };
  }

  const prisma = {
    hrmConfiguration: {
      findFirst: async () => dbState.hrmConfig,
    },
    employee: {
      findMany: async ({ where = {} } = {}) => dbState.employees.filter((e) => (!where.status || e.status === where.status) && (!where.clientId || e.clientId === where.clientId)),
      findUnique: async ({ where }) => dbState.employees.find((e) => e.id === where.id || e.employeeId === where.employeeId) || null,
      findFirst: async ({ where }) => dbState.employees.find((e) => e.id === where?.id || e.employeeId === where?.employeeId) || null,
    },
    salaryComponent: {
      count: async () => dbState.salaryComponents.length,
      findMany: async () => dbState.salaryComponents,
    },
    salaryStructure: {
      findFirst: async () => dbState.salaryStructures[0],
    },
    employeeSalaryAssignment: {
      findMany: async ({ where = {} } = {}) =>
        dbState.salaryAssignments
          .filter((a) => where.isCurrent === undefined || a.isCurrent === where.isCurrent)
          .map((a) => ({
            ...a,
            employee: dbState.employees.find((e) => e.id === a.employeeId),
            structure: dbState.salaryStructures[0],
          })),
      findFirst: async ({ where = {} } = {}) => {
        const match = dbState.salaryAssignments.find((a) => a.employeeId === where.employeeId);
        return match ? { ...match, structure: dbState.salaryStructures[0] } : null;
      },
    },
    statutoryRule: {
      findFirst: async ({ where = {} } = {}) =>
        dbState.statutoryRules.find((r) => (!where.ruleType || r.ruleType === where.ruleType) && (where.clientId === undefined || r.clientId === where.clientId) && (!where.state || r.state === where.state) && (where.isActive === undefined || r.isActive === where.isActive)) || null,
      findMany: async ({ where = {} } = {}) =>
        dbState.statutoryRules.filter((r) => (!where.ruleType || r.ruleType === where.ruleType) && (where.isActive === undefined || r.isActive === where.isActive)),
      create: async ({ data }) => {
        const r = { id: oid('rule'), ...data };
        dbState.statutoryRules.push(r);
        return r;
      },
    },
    attendance: {
      findMany: async ({ where = {} } = {}) =>
        dbState.attendance.filter((a) => {
          if (where.employeeId && a.employeeId !== where.employeeId) return false;
          if (where.date?.startsWith && !a.date.startsWith(where.date.startsWith)) return false;
          return true;
        }),
      create: async ({ data }) => {
        const row = { id: oid('att'), ...data };
        dbState.attendance.push(row);
        return row;
      },
    },
    leaveRequest: {
      findMany: async ({ where = {} } = {}) =>
        dbState.leaveRequests.filter((l) => {
          if (where.employeeId && l.employeeId !== where.employeeId) return false;
          if (where.status && l.status !== where.status) return false;
          return true;
        }),
      count: async ({ where = {} } = {}) =>
        dbState.leaveRequests.filter((l) => {
          if (where.employeeId && l.employeeId !== where.employeeId) return false;
          if (where.status && l.status !== where.status) return false;
          return true;
        }).length,
    },
    payrollAdjustment: {
      findMany: async ({ where = {} } = {}) =>
        dbState.payrollAdjustments
          .filter((a) => {
            if (where.employeeId && a.employeeId !== where.employeeId) return false;
            if (where.status && a.status !== where.status) return false;
            if (where.effectivePeriodCode?.in && !where.effectivePeriodCode.in.includes(a.effectivePeriodCode)) return false;
            if (typeof where.effectivePeriodCode === 'string' && a.effectivePeriodCode !== where.effectivePeriodCode) return false;
            return true;
          })
          .map((a) => ({
            ...a,
            employee: dbState.employees.find((e) => e.id === a.employeeId),
          })),
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const a of dbState.payrollAdjustments) {
          const matchEmp = !where.employeeId || a.employeeId === where.employeeId;
          const matchStatus = !where.status || a.status === where.status;
          const matchPeriod = !where.effectivePeriodCode?.in || where.effectivePeriodCode.in.includes(a.effectivePeriodCode);
          if (matchEmp && matchStatus && matchPeriod) {
            Object.assign(a, data);
            count++;
          }
        }
        return { count };
      },
    },
    reimbursementClaim: {
      findMany: async ({ where = {} } = {}) =>
        dbState.reimbursementClaims.filter((r) => {
          if (where.employeeId && r.employeeId !== where.employeeId) return false;
          if (where.status && r.status !== where.status) return false;
          if (where.claimDate && !filterDateRange(r.claimDate, where.claimDate)) return false;
          return true;
        }),
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const r of dbState.reimbursementClaims) {
          if ((!where.employeeId || r.employeeId === where.employeeId) && (!where.status || r.status === where.status) && (!where.claimDate || filterDateRange(r.claimDate, where.claimDate))) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      },
    },
    employeeLoan: {
      findMany: async ({ where = {} } = {}) =>
        dbState.employeeLoans.filter((l) => (!where.employeeId || l.employeeId === where.employeeId) && (!where.status || l.status === where.status)),
      update: async ({ where, data }) => {
        const l = dbState.employeeLoans.find((x) => x.id === where.id);
        if (l) Object.assign(l, data);
        return l;
      },
    },
    payrollPeriod: {
      findUnique: async ({ where, include }) => {
        const p = dbState.payrollPeriods.find((x) => x.id === where?.id || x.periodCode === where?.periodCode);
        if (!p) return null;
        return include ? hydratePeriod(p) : { ...p };
      },
      create: async ({ data }) => {
        const p = { id: oid('per'), ...data };
        dbState.payrollPeriods.push(p);
        return { ...p };
      },
      update: async ({ where, data }) => {
        const p = dbState.payrollPeriods.find((x) => x.id === where.id);
        Object.assign(p, data);
        return { ...p };
      },
    },
    payrollRecord: {
      findMany: async ({ where = {} } = {}) =>
        dbState.payrollRecords.filter((r) => {
          if (where.employeeId && r.employeeId !== where.employeeId) return false;
          if (where.periodId?.not && r.periodId === where.periodId.not) return false;
          if (where.status?.in && !where.status.in.includes(r.status)) return false;
          return true;
        }),
      create: async ({ data }) => {
        const id = oid('rec');
        const { earningsItems, deductionItems, ...rest } = data;
        const rec = {
          id,
          ...rest,
          earningsItems: earningsItems?.create || [],
          deductionItems: deductionItems?.create || [],
          adjustmentItems: [],
          payslip: null,
        };
        dbState.payrollRecords.push(rec);
        return rec;
      },
      deleteMany: async ({ where = {} } = {}) => {
        const before = dbState.payrollRecords.length;
        dbState.payrollRecords = dbState.payrollRecords.filter((r) => r.periodId !== where.periodId);
        return { count: before - dbState.payrollRecords.length };
      },
    },
    payslip: {
      findFirst: async ({ where = {} } = {}) =>
        dbState.payslips.find((x) => !where.payslipNumber?.startsWith || x.payslipNumber.startsWith(where.payslipNumber.startsWith)) || null,
      findUnique: async ({ where = {} } = {}) =>
        dbState.payslips.find((x) => (where.id && x.id === where.id) || (where.payslipNumber && x.payslipNumber === where.payslipNumber) || (where.payrollRecordId && x.payrollRecordId === where.payrollRecordId)) || null,
      upsert: async ({ where, create, update }) => {
        let p = dbState.payslips.find((x) => x.payrollRecordId === where.payrollRecordId);
        if (p) Object.assign(p, update);
        else {
          p = { id: oid('psl'), ...create };
          dbState.payslips.push(p);
        }
        return p;
      },
      findMany: async ({ where = {} } = {}) =>
        dbState.payslips
          .filter((p) => (!where.employeeId || p.employeeId === where.employeeId) && (!where.periodCode || p.periodCode === where.periodCode))
          .map((p) => ({
            ...p,
            employee: dbState.employees.find((e) => e.id === p.employeeId),
            payrollRecord: dbState.payrollRecords.find((r) => r.id === p.payrollRecordId),
          })),
    },
    payrollException: {
      deleteMany: async ({ where = {} } = {}) => {
        dbState.payrollExceptions = dbState.payrollExceptions.filter((e) => !(e.periodId === where.periodId && e.status === where.status));
        return { count: 0 };
      },
      create: async ({ data }) => {
        const ex = { id: oid('exc'), ...data };
        dbState.payrollExceptions.push(ex);
        return ex;
      },
      count: async ({ where = {} } = {}) =>
        dbState.payrollExceptions.filter((e) => (!where.periodId || e.periodId === where.periodId) && (!where.severity || e.severity === where.severity) && (!where.status || e.status === where.status)).length,
    },
    payrollApprovalLog: {
      create: async ({ data }) => {
        const log = { id: oid('apl'), timestamp: new Date(), ...data };
        dbState.payrollApprovalLogs.push(log);
        return log;
      },
    },
    auditLog: { create: async () => ({}) },
    $runCommandRaw: async () => ({ cursor: { firstBatch: [] } }),
    $transaction: async (fn) => fn(prisma),
  };

  const prismaLib = loadTsModule('src/lib/prisma.ts', { '@prisma/client': { PrismaClient: class {} } });
  prismaLib.prisma = prisma;

  const mocks = {
    '@/lib/prisma': { ...prismaLib, prisma },
    'src/lib/prisma': { ...prismaLib, prisma },
    '@/lib/audit': { logAuditEvent: async () => {} },
    'src/lib/audit': { logAuditEvent: async () => {} },
    '@/lib/services/ems-service': { getHolidays: async () => [] },
    'src/lib/services/ems-service': { getHolidays: async () => [] },
  };

  return {
    dbState,
    ids: { clientAId, emp1Id, emp2Id },
    payrollService: loadTsModule('src/services/hrm/payroll.service.ts', mocks),
    configService: { load: () => loadTsModule('src/services/hrm/config.service.ts', mocks) },
  };
}

test('E2E Payroll Period Lifecycle (DRAFT -> PENDING_REVIEW -> APPROVED -> FINALIZED) with mathematical audit', async () => {
  const { dbState, ids, payrollService } = createPayrollSyntheticDb({
    lopPolicy: 'WORKING_DAYS',
    workingDaysPerMonth: 26,
    month: 4,
    year: 2026,
  });

  const actor = { id: 'u_admin', fullName: 'Payroll Auditor', role: 'SUPER_ADMIN' };

  // Step 1: Create DRAFT period
  const created = await payrollService.createPayrollPeriod(4, 2026, actor, ids.clientAId);
  assert.equal(created.status, 'DRAFT');

  // Cannot finalize DRAFT before processing
  await assert.rejects(() => payrollService.finalizePayrollPeriod(created.id, actor), /DRAFT/i);

  // Step 2: Process Payroll
  const processed = await payrollService.processPayrollPeriod(created.id, actor, ids.clientAId);
  assert.equal(processed.status, 'PENDING_REVIEW');
  assert.equal(processed.recordsCount, 2);

  // Cannot finalize PENDING_REVIEW before approval sign-off
  await assert.rejects(() => payrollService.finalizePayrollPeriod(created.id, actor), /approval sign-off|APPROVED/i);

  // Verify independent hand-computed values for Emp1:
  // Base monthly = 150,000; LOP = 1 day (WORKING_DAYS=26) -> lopDeduction = round(150000 / 26) = 5769
  // adjustedGross = 150000 - 5769 = 144231
  // Overtime = 2 hrs * 250 * 1.5 = 750
  // Approved bonus adjustment = 10,000 (Pending bonus 99,999 MUST be ignored!)
  // totalGrossEarnings = 144231 + 750 + 10000 = 154981
  // PF (12% of ceiling 15,000) = 1800 employee, 1800 employer
  // ESI = 0 (baseMonthly 150,000 > 21,000)
  // PT (Maharashtra > 10,000 non-Feb) = 200
  // Loan EMI = min(5000, 4000) = 4000
  // Deduction adjustment = 1000
  // Approved Reimbursements (within Jan) = 2500 (future Feb claim 8888 MUST be ignored!)
  const rec1 = dbState.payrollRecords.find((r) => r.employeeId === ids.emp1Id);
  assert.ok(rec1, 'Emp1 PayrollRecord created');
  assert.equal(rec1.status, 'PROCESSED');
  assert.equal(rec1.unpaidDays, 1);
  assert.equal(rec1.lopDeduction, Math.round(150000 / 26));
  assert.equal(rec1.overtimeHours, 2);
  assert.equal(rec1.overtimePay, 750);
  assert.equal(rec1.bonus, 10000);
  assert.equal(rec1.totalEarnings, (150000 - Math.round(150000 / 26)) + 750 + 10000);
  assert.equal(rec1.pfEmployee, 1800);
  assert.equal(rec1.pfEmployer, 1800);
  assert.equal(rec1.esiEmployee, 0);
  assert.equal(rec1.pt, 200);
  assert.equal(rec1.reimbursements, 2500);
  assert.ok(rec1.tds > 0, `Expected non-zero Section 115BAC TDS on ₹1.55L/mo, got ${rec1.tds}`);

  const expectedTotalDed = rec1.pfEmployee + rec1.pt + rec1.tds + rec1.esiEmployee + 4000 + 1000;
  assert.equal(rec1.totalDeductions, expectedTotalDed);
  assert.equal(rec1.netPay, rec1.totalEarnings - expectedTotalDed + 2500);

  // Verify Emp2 (Zero Attendance) is placed on HOLD with 0 net pay
  const rec2 = dbState.payrollRecords.find((r) => r.employeeId === ids.emp2Id);
  assert.equal(rec2.status, 'HOLD');
  assert.equal(rec2.netPay, 0);

  // Exception gate check: pending adjustment creates BLOCKING exception preventing approval until resolved
  assert.ok(dbState.payrollExceptions.some((e) => e.severity === 'BLOCKING' && e.status === 'OPEN'));
  await assert.rejects(() => payrollService.approvePayrollPeriod(created.id, actor), /blocking audit exception/i);

  // Resolve blocking exceptions (simulating exception resolution workflow), then approve
  for (const ex of dbState.payrollExceptions) {
    if (ex.severity === 'BLOCKING') ex.status = 'RESOLVED';
  }

  // Step 3: Approve Payroll
  const approved = await payrollService.approvePayrollPeriod(created.id, actor, 'Audited and approved');
  assert.equal(approved.status, 'APPROVED');

  // Step 4: Finalize Payroll
  const finalized = await payrollService.finalizePayrollPeriod(created.id, actor);
  assert.equal(finalized.status, 'FINALIZED');

  // Only Emp1 gets a published payslip; Emp2 (HOLD) must NOT get a payslip
  const emp1Payslips = await payrollService.getPayslips({ employeeId: ids.emp1Id });
  const emp2Payslips = await payrollService.getPayslips({ employeeId: ids.emp2Id });
  assert.equal(emp1Payslips.length, 1);
  assert.equal(emp1Payslips[0].netSalary, rec1.netPay);
  assert.equal(emp1Payslips[0].isPublished, true);
  assert.equal(emp2Payslips.length, 0, 'HOLD record must not generate published payslip');

  // Loan EMI closes loan and increments repaidAmount
  const loanAfter = dbState.employeeLoans[0];
  assert.equal(loanAfter.remainingBalance, 0);
  assert.equal(loanAfter.repaidAmount, 10000);
  assert.equal(loanAfter.status, 'CLOSED');

  // Reimbursement marked PAID (future claim remains APPROVED); adjustment marked PROCESSED
  assert.equal(dbState.reimbursementClaims.find((r) => r.id === 'rmb_1').status, 'PAID');
  assert.equal(dbState.reimbursementClaims.find((r) => r.id === 'rmb_future').status, 'APPROVED');
  assert.equal(dbState.payrollAdjustments.find((a) => a.id === 'adj_bonus').status, 'PROCESSED');

  // Immutability check: cannot re-process, re-approve, or re-finalize FINALIZED period
  await assert.rejects(() => payrollService.processPayrollPeriod(created.id, actor, ids.clientAId), /finalized/i);
  await assert.rejects(() => payrollService.approvePayrollPeriod(created.id, actor), /finalized/i);
  await assert.rejects(() => payrollService.finalizePayrollPeriod(created.id, actor), /finalized/i);
});

test('[AUDIT FINDING P2-PAY-01] CALENDAR_DAYS LOP policy payableDays/presentDays must match calendarDays - lopDays (31 - 1 = 30)', async () => {
  const { dbState, ids, payrollService } = createPayrollSyntheticDb({
    lopPolicy: 'CALENDAR_DAYS',
    workingDaysPerMonth: 26,
    month: 1, // 31 calendar days
    year: 2026,
  });
  const actor = { id: 'u_admin', fullName: 'Payroll Auditor', role: 'SUPER_ADMIN' };
  const created = await payrollService.createPayrollPeriod(1, 2026, actor, ids.clientAId);
  await payrollService.processPayrollPeriod(created.id, actor, ids.clientAId);
  const rec1 = dbState.payrollRecords.find((r) => r.employeeId === ids.emp1Id);
  assert.equal(rec1.lopDeduction, Math.round((150000 / 31) * 1), 'LOP rupee deduction uses 31 calendar days correctly');
  assert.equal(rec1.payableDays, 30, `Expected payableDays = 31 - 1 = 30 under CALENDAR_DAYS policy, got ${rec1.payableDays}`);
});
