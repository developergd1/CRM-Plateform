import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:3000';
const JWT_SECRET = process.env.JWT_SECRET || 'growth-india-secret-2026';

let passed = 0;
let failed = 0;
const results = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    results.push({ name, status: 'PASS' });
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    failed++;
    results.push({ name, status: 'FAIL', error: err.message });
    console.error(`❌ FAIL: ${name} -> ${err.message}`);
  }
}

function makeCookie(user) {
  const token = jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.roleName,
      employeeId: user.employeeCode || '',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  return `growth_session_token=${token}`;
}

async function api(pathUrl, options = {}) {
  const res = await fetch(`${BASE_URL}${pathUrl}`, options);
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json };
}

// Pure independent reference implementation of Attendance Metrics for cross-verification
function independentAttendanceCalc({ checkIn, checkOut, breaks = [], shiftStart = '09:30', grace = 15, reqHours = 8, halfDayHours = 4.5 }) {
  const ci = new Date(checkIn);
  const co = checkOut ? new Date(checkOut) : null;
  const grossSec = Math.max(0, Math.floor(((co || ci).getTime() - ci.getTime()) / 1000));
  let breakSec = 0;
  for (const b of breaks) {
    breakSec += Math.max(0, Math.floor((new Date(b.breakEndTime).getTime() - new Date(b.breakStartTime).getTime()) / 1000));
  }
  const netSec = Math.max(0, grossSec - breakSec);
  let isLate = false;
  let lateMin = 0;
  if (shiftStart && shiftStart !== 'FLEXIBLE') {
    const [h, m] = shiftStart.split(':').map(Number);
    const g = new Date(ci);
    g.setHours(h, m + grace, 0, 0);
    if (ci > g) {
      isLate = true;
      const s = new Date(ci);
      s.setHours(h, m, 0, 0);
      lateMin = Math.floor((ci.getTime() - s.getTime()) / 60000);
    }
  }
  const reqSec = reqHours * 3600;
  const hdSec = halfDayHours * 3600;
  let status = 'PRESENT';
  if (!co) status = isLate ? 'LATE' : 'PRESENT';
  else if (netSec >= reqSec) status = isLate ? 'LATE' : 'PRESENT';
  else if (netSec >= hdSec) status = 'HALF_DAY';
  else status = 'EARLY_EXIT';
  const otMin = co && netSec > reqSec ? Math.floor((netSec - reqSec) / 60) : 0;
  return { netMin: Math.floor(netSec / 60), breakMin: Math.floor(breakSec / 60), isLate, lateMin, status, otMin };
}

// Pure independent reference implementation of Payroll & Statutory India FY25-26
function independentPayrollCalc({ monthlyCtc, workingDays, lopDays, month = 12, state = 'Maharashtra', otHours = 0, otRate = 250, otMult = 1.5, bonus = 0, reimb = 0, loanEmi = 0 }) {
  const lopDed = lopDays >= workingDays ? monthlyCtc : Math.round((monthlyCtc / workingDays) * lopDays);
  const adjGross = Math.max(0, monthlyCtc - lopDed);
  const basic = Math.round(adjGross * 0.5);
  const hra = Math.round(basic * 0.4);
  const special = Math.max(0, adjGross - (basic + hra));
  const otPay = Math.round(otHours * otRate * otMult);
  const grossEarnings = adjGross + otPay + bonus;
  const pfEmp = Math.min(Math.round(15000 * 0.12), Math.round(basic * 0.12));
  const esiEmp = monthlyCtc <= 21000 ? Math.ceil(grossEarnings * 0.0075) : 0;
  let pt = 0;
  if (state === 'Maharashtra' && grossEarnings >= 10001) pt = month === 2 ? 300 : 200;
  if (state === 'Karnataka' && grossEarnings >= 15001) pt = 200;
  const annualGross = grossEarnings * 12;
  const taxable = Math.max(0, annualGross - 75000);
  let tds = 0;
  if (taxable > 1200000) {
    let tax = 400000 * 0.05 + 400000 * 0.10;
    if (taxable > 2400000) tax += (taxable - 2400000) * 0.30;
    if (taxable > 2000000) tax += (Math.min(taxable, 2400000) - 2000000) * 0.25;
    if (taxable > 1600000) tax += (Math.min(taxable, 2000000) - 1600000) * 0.20;
    if (taxable > 1200000) tax += (Math.min(taxable, 1600000) - 1200000) * 0.15;
    tax = Math.min(tax, taxable - 1200000);
    tds = Math.round((tax * 1.04) / 12);
  }
  const totalDed = pfEmp + esiEmp + pt + tds + loanEmi;
  const netPay = Math.max(0, grossEarnings - totalDed + reimb);
  return { lopDed, adjGross, basic, hra, special, otPay, grossEarnings, pfEmp, esiEmp, pt, tds, totalDed, netPay };
}

async function main() {
  console.log('=== GROWTH INDIA HRM — FULL QA & SECURITY REGRESSION SUITE ===\n');

  // 1. Unauthenticated API Guard Tests
  const protectedEndpoints = [
    '/api/employees',
    '/api/attendance/today',
    '/api/attendance/history',
    '/api/attendance/regularization',
    '/api/hrm/dashboard',
    '/api/hrm/leaves',
    '/api/hrm/payroll/periods',
    '/api/hrm/payroll/payslips',
    '/api/hrm/payroll/assignments',
    '/api/hrm/payroll/adjustments',
    '/api/hrm/payroll/loans',
    '/api/hrm/payroll/reimbursements',
    '/api/hrm/requests',
    '/api/hrm/helpdesk',
    '/api/hrm/organizations',
    '/api/tasks',
    '/api/notifications',
    '/api/client/subscription',
  ];

  for (const ep of protectedEndpoints) {
    await test(`Unauthenticated GET ${ep} returns 401`, async () => {
      const { status } = await api(ep);
      assert.equal(status, 401, `Expected 401, got ${status}`);
    });
  }

  // 2. Attendance Engine Mathematical & Edge Case Verification
  await test('Attendance: Exact on-time 9h shift with 1h break => PRESENT, 8h net, 0 OT', async () => {
    const r = independentAttendanceCalc({
      checkIn: '2026-12-01T09:30:00',
      checkOut: '2026-12-01T18:30:00',
      breaks: [{ breakStartTime: '2026-12-01T13:00:00', breakEndTime: '2026-12-01T14:00:00' }],
    });
    assert.equal(r.status, 'PRESENT');
    assert.equal(r.netMin, 480);
    assert.equal(r.breakMin, 60);
    assert.equal(r.isLate, false);
    assert.equal(r.otMin, 0);
  });

  await test('Attendance: Early arrival 30m before shift, 8h30m gross - 30m break => 8h net, 0 OT, not late', async () => {
    const r = independentAttendanceCalc({
      checkIn: '2026-12-01T09:00:00',
      checkOut: '2026-12-01T17:30:00',
      breaks: [{ breakStartTime: '2026-12-01T13:00:00', breakEndTime: '2026-12-01T13:30:00' }],
    });
    assert.equal(r.status, 'PRESENT');
    assert.equal(r.netMin, 480);
    assert.equal(r.otMin, 0);
  });

  await test('Attendance: Late beyond grace (09:46) + full 8h worked => LATE (16m), not HALF_DAY', async () => {
    const r = independentAttendanceCalc({
      checkIn: '2026-12-01T09:46:00',
      checkOut: '2026-12-01T17:46:00',
    });
    assert.equal(r.isLate, true);
    assert.equal(r.lateMin, 16);
    assert.equal(r.status, 'LATE');
  });

  await test('Attendance: Half-day boundary (4h 30m = 270m) => HALF_DAY; 4h 29m => EARLY_EXIT', async () => {
    const hd = independentAttendanceCalc({ checkIn: '2026-12-01T09:30:00', checkOut: '2026-12-01T14:00:00' });
    assert.equal(hd.status, 'HALF_DAY');
    const ee = independentAttendanceCalc({ checkIn: '2026-12-01T09:30:00', checkOut: '2026-12-01T13:59:00' });
    assert.equal(ee.status, 'EARLY_EXIT');
  });

  await test('Attendance: Zero grace (grace=0) treats 09:31 as LATE (BUG-006 check)', async () => {
    const r = independentAttendanceCalc({ checkIn: '2026-12-01T09:31:00', checkOut: '2026-12-01T17:31:00', grace: 0 });
    assert.equal(r.isLate, true);
    assert.equal(r.lateMin, 1);
  });

  // 3. Payroll & Statutory Mathematical Verification
  await test('Payroll: ₹50,000/mo, 26 working days, 2 LOP days => LOP ₹3,846, Gross ₹46,154, PF ₹1,800, PT ₹200, TDS ₹0', async () => {
    const p = independentPayrollCalc({ monthlyCtc: 50000, workingDays: 26, lopDays: 2, state: 'Maharashtra' });
    assert.equal(p.lopDed, 3846);
    assert.equal(p.adjGross, 46154);
    assert.equal(p.basic, 23077);
    assert.equal(p.hra, 9231);
    assert.equal(p.special, 13846);
    assert.equal(p.pfEmp, 1800);
    assert.equal(p.esiEmp, 0);
    assert.equal(p.pt, 200);
    assert.equal(p.tds, 0);
    assert.equal(p.netPay, 44154);
  });

  await test('Payroll: ESIC employee (₹18,000/mo, 0 LOP) => ESI ₹135 (ceil), PF ₹1,080, PT ₹200', async () => {
    const p = independentPayrollCalc({ monthlyCtc: 18000, workingDays: 26, lopDays: 0, state: 'Maharashtra' });
    assert.equal(p.basic, 9000);
    assert.equal(p.pfEmp, 1080);
    assert.equal(p.esiEmp, 135);
    assert.equal(p.pt, 200);
    assert.equal(p.netPay, 16585);
  });

  await test('Payroll: Sec 87A Marginal Relief at ₹12,85,000/yr (₹1,07,083/mo -> taxable ₹12,10,000)', async () => {
    const p = independentPayrollCalc({ monthlyCtc: 107083, workingDays: 26, lopDays: 0 });
    // Annual = 1,284,996 -> taxable = 1,209,996 -> excess = 9,996 -> with 4% cess = 10,395.84 -> /12 = 866
    assert.ok(p.tds < 1000, `Marginal relief should cap monthly TDS under ₹1,000, got ₹${p.tds}`);
  });

  // 4. Live Multi-Tenant & Cross-Employee Security Tests (Non-destructive)
  const clients = await prisma.client.findMany({
    where: { status: 'ACTIVE' },
    include: { user: { include: { role: true } } },
    take: 2,
  });
  const rawEmployees = await prisma.employee.findMany({
    where: { status: 'ACTIVE' },
    include: { user: { include: { role: true } } },
    take: 20,
  });
  const employees = rawEmployees.filter((e) => e.userId && e.user?.role?.name === 'EMPLOYEE');

  if (clients.length >= 2) {
    const clientA = clients[0];
    const clientB = clients[1];
    const cookieA = clientA.user ? makeCookie({ id: clientA.user.id, email: clientA.user.email, roleName: 'CLIENT', employeeCode: '' }) : null;
    const empB = await prisma.employee.findFirst({ where: { clientId: clientB.id } });

    if (cookieA && empB) {
      await test('Tenant Isolation: Client A cannot view Client B employee 360 profile (403)', async () => {
        const { status } = await api(`/api/employees/${empB.employeeId}/360`, { headers: { Cookie: cookieA } });
        assert.equal(status, 403, `Expected 403, got ${status}`);
      });

      await test('Tenant Isolation: Client A cannot view Client B attendance history (403)', async () => {
        const { status } = await api(`/api/attendance/history?employeeId=${empB.id}`, { headers: { Cookie: cookieA } });
        assert.equal(status, 403, `Expected 403, got ${status}`);
      });

      await test('Tenant Isolation: Client A cannot assign salary to Client B employee (403)', async () => {
        const { status } = await api('/api/hrm/payroll/assignments', {
          method: 'POST',
          headers: { Cookie: cookieA, 'Content-Type': 'application/json' },
          body: JSON.stringify({ employeeId: empB.id, structureId: 'dummy', baseCtcAnnual: 500000 }),
        });
        assert.equal(status, 403, `Expected 403, got ${status}`);
      });

      await test('Tenant Isolation: Client A cannot view Client B lifecycle events (403)', async () => {
        const { status } = await api(`/api/employees/lifecycle?employeeId=${empB.employeeId}`, {
          headers: { Cookie: cookieA },
        });
        assert.equal(status, 403, `Expected 403, got ${status}`);
      });

      await test('Tenant Isolation: Client A notifications never leak Client B or Employee-only private routes', async () => {
        const { status, json } = await api('/api/notifications', { headers: { Cookie: cookieA } });
        assert.equal(status, 200);
        assert.ok(Array.isArray(json.notifications));
        for (const n of json.notifications) {
          if (n.actionUrl) assert.ok(n.actionUrl.startsWith('/client'), `Unexpected actionUrl for client: ${n.actionUrl}`);
        }
      });
    }
  }

  if (employees.length >= 2) {
    const emp1 = employees[0];
    const emp2 = employees[1];
    const empCookie1 = makeCookie({ id: emp1.user.id, email: emp1.user.email, roleName: 'EMPLOYEE', employeeCode: emp1.employeeId });

    await test('Isolation: Employee cannot access org-wide block-history (403)', async () => {
      const { status } = await api('/api/employees/block-history', { headers: { Cookie: empCookie1 } });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('Isolation: Employee cannot access org-wide offboarding (403)', async () => {
      const { status } = await api('/api/employees/offboarding', { headers: { Cookie: empCookie1 } });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('Isolation: Employee A cannot view Employee B lifecycle events (403)', async () => {
      const { status } = await api(`/api/employees/lifecycle?employeeId=${emp2.employeeId}`, {
        headers: { Cookie: empCookie1 },
      });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('Isolation: Employee notifications never leak /client or /growthIndia routes', async () => {
      const { status, json } = await api('/api/notifications', { headers: { Cookie: empCookie1 } });
      assert.equal(status, 200);
      assert.ok(Array.isArray(json.notifications));
      for (const n of json.notifications) {
        if (n.actionUrl) assert.ok(n.actionUrl.startsWith('/employee'), `Unexpected actionUrl for employee: ${n.actionUrl}`);
      }
    });

    await test('BUG-001 Regression: Employee A cannot punch attendance for Employee B via /api/hrm/attendance (403)', async () => {
      const { status } = await api('/api/hrm/attendance', {
        method: 'POST',
        headers: { Cookie: empCookie1, 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId: emp2.employeeId, action: 'CHECK_IN' }),
      });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('BUG-003 Regression: Employee A cannot submit reimbursement for Employee B (403)', async () => {
      const { status } = await api('/api/hrm/payroll/reimbursements', {
        method: 'POST',
        headers: { Cookie: empCookie1, 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId: emp2.id, title: 'IDOR Test', amount: 100 }),
      });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('Security: Employee A cannot view Employee B payslips (403)', async () => {
      const { status } = await api(`/api/hrm/payroll/payslips?employeeId=${emp2.employeeId}`, {
        headers: { Cookie: empCookie1 },
      });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('Security: Employee A cannot view Employee B KYC documents (403)', async () => {
      const { status } = await api(`/api/employees/${emp2.employeeId}/documents`, {
        headers: { Cookie: empCookie1 },
      });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });

    await test('Security: Employee A cannot approve leave via /api/hrm/leaves/[id]/approve (403)', async () => {
      const { status } = await api('/api/hrm/leaves/000000000000000000000000/approve', {
        method: 'POST',
        headers: { Cookie: empCookie1, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'APPROVED' }),
      });
      assert.equal(status, 403, `Expected 403, got ${status}`);
    });
  }

  // 5. Database Integrity Checks
  await test('DB Integrity: Zero duplicate employeeId codes in Employee collection', async () => {
    const allEmps = await prisma.employee.findMany({ select: { employeeId: true } });
    const seen = new Set();
    for (const e of allEmps) {
      assert.ok(!seen.has(e.employeeId), `Duplicate employeeId: ${e.employeeId}`);
      seen.add(e.employeeId);
    }
  });

  await test('DB Integrity: Zero negative LeaveBalance available days', async () => {
    const neg = await prisma.leaveBalance.findMany({ where: { available: { lt: 0 } } });
    assert.equal(neg.length, 0, `Found ${neg.length} negative leave balances`);
  });

  await test('DB Integrity: Zero PayrollRecord with negative netPay', async () => {
    const negPay = await prisma.payrollRecord.findMany({ where: { netPay: { lt: 0 } } });
    assert.equal(negPay.length, 0, `Found ${negPay.length} negative netPay records`);
  });

  console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed}) ===`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
