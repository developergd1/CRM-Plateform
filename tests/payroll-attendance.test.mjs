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
        if (fs.existsSync(candidate)) return loadTsModule(targetRel + ext, mocks);
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const resolvedAbs = path.resolve(dir, specifier);
      const targetRel = path.relative(ROOT, resolvedAbs).replace(/\\/g, '/');
      if (mocks[targetRel]) return mocks[targetRel];
      for (const ext of ['.ts', '.tsx', '.js']) {
        if (fs.existsSync(resolvedAbs + ext)) return loadTsModule(targetRel + ext, mocks);
      }
    }
    return require(specifier);
  };

  new vm.Script(`(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`, {
    filename: fullPath,
  }).runInThisContext()(mod.exports, customRequire, mod, fullPath, dir);
  return mod.exports;
}

const payrollCalc = loadTsModule('src/lib/payroll-calculator.ts');
const attendanceCalc = loadTsModule('src/lib/attendance-calculator.ts', {
  'src/lib/work-policy': {},
});

test('countScheduledWorkDaysInMonth accounts for workDays and holidays (PAYABLE_DAYS)', () => {
  // April 2026: 30 days, Mon-Fri = 22 weekdays; minus 1 holiday -> 21
  const holidays = new Set(['2026-04-14']);
  const monFri = payrollCalc.countScheduledWorkDaysInMonth(2026, 4, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], holidays);
  const monSat = payrollCalc.countScheduledWorkDaysInMonth(2026, 4, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], new Set());

  assert.equal(monFri, 21);
  assert.equal(monSat, 26);
});

test('calculateStructureEarnings evaluates custom SalaryStructure components and balances gross', () => {
  const result = payrollCalc.calculateStructureEarnings({
    adjustedGross: 80000,
    baseMonthly: 100000, // 0.8 proration
    components: [
      { defaultAmount: 0, component: { code: 'BASIC', name: 'Basic', type: 'EARNING', calculationType: 'PERCENTAGE', percentageValue: 40 } },
      { defaultAmount: 0, component: { code: 'HRA', name: 'HRA', type: 'EARNING', calculationType: 'PERCENTAGE', percentageValue: 50 } },
      { defaultAmount: 2000, component: { code: 'CONVEYANCE', name: 'Conveyance', type: 'EARNING', calculationType: 'FIXED' } },
      { defaultAmount: 0, component: { code: 'SPECIAL_ALLOWANCE', name: 'Special Allowance', type: 'EARNING', calculationType: 'FORMULA' } },
    ],
  });

  // 40% of 80k = 32,000 Basic; 50% of 32k = 16,000 HRA; Conveyance 2000 * 0.8 = 1600; Special Allowance = 30,400
  assert.equal(result.basicAmount, 32000);
  assert.equal(result.hraAmount, 16000);
  assert.equal(result.specialAllowance, 30400);
  const sum = result.earningsList.reduce((acc, i) => acc + i.amount, 0);
  assert.equal(sum, 80000);
});

test('calculateTdsDeduction supports Section 115BAC rebate, slabs, YTD credit, and flat overrides', () => {
  // 1. Under ₹12L taxable (₹1,00,000/mo = ₹12,00,000/yr minus 75k std ded) -> ₹0 TDS
  const tdsExempt = payrollCalc.calculateTdsDeduction({
    totalGrossEarnings: 100000,
    tdsRule: { employeeRate: 5, rateType: 'PERCENTAGE', isActive: true },
  });
  assert.equal(tdsExempt, 0);

  // 2. ₹2,00,000/mo = ₹24,00,000/yr - 75,000 std ded = ₹23,25,000 taxable -> positive TDS
  const tdsHigh = payrollCalc.calculateTdsDeduction({
    totalGrossEarnings: 200000,
    tdsRule: { employeeRate: 5, rateType: 'PERCENTAGE', isActive: true },
  });
  assert.ok(tdsHigh > 20000 && tdsHigh < 30000);

  // 3. Flat percentage rule override (e.g. 10% flat above ₹50,000)
  const tdsFlat = payrollCalc.calculateTdsDeduction({
    totalGrossEarnings: 80000,
    tdsRule: {
      employeeRate: 10,
      threshold: 50000,
      rateType: 'PERCENTAGE',
      applicableConditions: JSON.stringify({ regime: 'FLAT_PERCENTAGE' }),
      isActive: true,
    },
  });
  assert.equal(tdsFlat, 8000);
});

test('calculateAttendanceMetrics handles IST day shifts and overnight shifts accurately', () => {
  // Day shift 09:30 IST (= 04:00 UTC), grace 15 min
  // Punch in at 10:00 IST (= 04:30 UTC) -> 30 minutes late
  const dayRes = attendanceCalc.calculateAttendanceMetrics({
    attendance: {
      checkInTime: new Date('2026-04-10T04:30:00.000Z'),
      checkOutTime: new Date('2026-04-10T13:30:00.000Z'),
      breaks: [],
      status: 'PRESENT',
    },
    policy: {
      shiftStartTime: '09:30',
      gracePeriodMinutes: 15,
      requiredDailyHours: 8,
      halfDayThresholdHours: 4.5,
    },
  });
  assert.equal(dayRes.isLate, true);
  assert.equal(dayRes.lateMinutes, 30);
  assert.equal(dayRes.netWorkMinutes, 540);
  assert.equal(dayRes.overtimeMinutes, 60);

  // Overnight shift 22:00 IST (= 16:30 UTC)
  // Punch in at 00:10 IST next day (= 18:40 UTC same calendar day) -> 130 minutes late (NOT early!)
  const nightRes = attendanceCalc.calculateAttendanceMetrics({
    attendance: {
      checkInTime: new Date('2026-04-10T18:40:00.000Z'),
      checkOutTime: new Date('2026-04-11T01:40:00.000Z'),
      breaks: [],
      status: 'PRESENT',
    },
    policy: {
      shiftStartTime: '22:00',
      gracePeriodMinutes: 15,
      requiredDailyHours: 8,
      halfDayThresholdHours: 4.5,
    },
  });
  assert.equal(nightRes.isLate, true);
  assert.equal(nightRes.lateMinutes, 130);
});
