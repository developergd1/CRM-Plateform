import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isAdminOrHR(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Platform Admin or HR access required' }, { status: 403 });
    }

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const [
      clients,
      employees,
      todayAttendance,
      monthAttendance,
      pendingLeaves,
      payrollPeriods,
      payrollRecords,
      openTickets,
      openRequests,
    ] = await Promise.all([
      prisma.client.findMany({
        select: {
          id: true,
          clientId: true,
          companyName: true,
          status: true,
          subscriptionPlan: true,
          assignedModules: true,
          createdAt: true,
        },
        orderBy: { companyName: 'asc' },
      }),
      prisma.employee.findMany({
        where: { employeeId: { not: 'GI-EMP-000001' } },
        select: { id: true, clientId: true, status: true },
      }),
      prisma.attendance.findMany({
        where: { date: todayStr },
        select: { employeeId: true, status: true },
      }),
      prisma.attendance.findMany({
        where: { date: { startsWith: monthPrefix } },
        select: { employeeId: true, status: true },
      }),
      prisma.leaveRequest.findMany({
        where: { status: 'PENDING' },
        select: { employeeId: true },
      }),
      prisma.payrollPeriod.findMany({
        orderBy: [{ year: 'desc' }, { month: 'desc' }],
        select: {
          id: true,
          periodCode: true,
          month: true,
          year: true,
          status: true,
          clientId: true,
          totalEmployees: true,
          totalGross: true,
          totalDeductions: true,
          totalNet: true,
        },
      }),
      prisma.payrollRecord.findMany({
        select: {
          periodId: true,
          employeeId: true,
          totalEarnings: true,
          totalDeductions: true,
          netPay: true,
          pfEmployee: true,
          pfEmployer: true,
          esiEmployee: true,
          esiEmployer: true,
          pt: true,
          tds: true,
          status: true,
        },
      }),
      prisma.helpdeskTicket.findMany({
        where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
        select: { employeeId: true },
      }),
      prisma.hrRequest.findMany({
        where: { status: { in: ['SUBMITTED', 'PENDING', 'IN_REVIEW'] } },
        select: { employeeId: true },
      }),
    ]);

    const empClientMap = new Map<string, string>();
    for (const e of employees) {
      if (e.clientId) empClientMap.set(e.id, e.clientId);
    }

    const todayPresentSet = new Set(
      todayAttendance
        .filter((a) => ['PRESENT', 'LATE', 'FULL_DAY', 'HALF_DAY', 'WFH'].includes(a.status))
        .map((a) => a.employeeId)
    );

    // Aggregate per-client metrics
    const clientAnalytics = clients.map((c) => {
      const cEmps = employees.filter((e) => e.clientId === c.id);
      const activeStaff = cEmps.filter((e) => e.status === 'ACTIVE').length;
      const presentToday = cEmps.filter((e) => todayPresentSet.has(e.id)).length;
      const empIdSet = new Set(cEmps.map((e) => e.id));

      const cMonthAtt = monthAttendance.filter((a) => empIdSet.has(a.employeeId));
      const cPresentMonth = cMonthAtt.filter((a) =>
        ['PRESENT', 'LATE', 'FULL_DAY', 'HALF_DAY', 'WFH'].includes(a.status)
      ).length;
      const attendanceRate =
        cMonthAtt.length > 0 ? Math.round((cPresentMonth / cMonthAtt.length) * 100) : 0;

      const cPendingLeaves = pendingLeaves.filter((l) => empIdSet.has(l.employeeId)).length;
      const cOpenSupport =
        openTickets.filter((t) => empIdSet.has(t.employeeId)).length +
        openRequests.filter((r) => empIdSet.has(r.employeeId)).length;

      const cPeriods = payrollPeriods.filter((p) => p.clientId === c.id);
      const latestPeriod = cPeriods[0] || null;
      const totalPayrollDisbursed = cPeriods
        .filter((p) => p.status === 'FINALIZED' || p.status === 'APPROVED' || p.status === 'PENDING_REVIEW')
        .reduce((sum, p) => sum + (p.totalNet || 0), 0);

      const modules = Array.isArray(c.assignedModules) ? c.assignedModules : ['CMS'];
      const planUpper = (c.subscriptionPlan || 'ENTERPRISE').toUpperCase();
      const maxEmployees =
        planUpper.includes('ENTERPRISE') ? 1000 : planUpper.includes('PRO') ? 250 : planUpper.includes('GROWTH') ? 100 : 50;

      return {
        id: c.id,
        clientId: c.clientId,
        companyName: c.companyName,
        status: c.status,
        plan: c.subscriptionPlan,
        assignedModules: modules,
        hrmEnabled: modules.includes('HRM') || modules.includes('ALL'),
        activeStaff,
        totalStaff: cEmps.length,
        maxEmployees,
        presentToday,
        attendanceRate,
        pendingLeaves: cPendingLeaves,
        openSupport: cOpenSupport,
        payrollCyclesCount: cPeriods.length,
        latestPeriod: latestPeriod
          ? {
              periodCode: latestPeriod.periodCode,
              status: latestPeriod.status,
              totalGross: latestPeriod.totalGross,
              totalDeductions: latestPeriod.totalDeductions,
              totalNet: latestPeriod.totalNet,
              totalEmployees: latestPeriod.totalEmployees,
            }
          : null,
        totalPayrollDisbursed,
      };
    });

    // Statutory totals across all payroll records
    const statutorySummary = payrollRecords.reduce(
      (acc, r) => {
        acc.pfTotal += (r.pfEmployee || 0) + (r.pfEmployer || 0);
        acc.esiTotal += (r.esiEmployee || 0) + (r.esiEmployer || 0);
        acc.ptTotal += r.pt || 0;
        acc.tdsTotal += r.tds || 0;
        acc.grossTotal += r.totalEarnings || 0;
        acc.netTotal += r.netPay || 0;
        return acc;
      },
      { pfTotal: 0, esiTotal: 0, ptTotal: 0, tdsTotal: 0, grossTotal: 0, netTotal: 0 }
    );

    // Monthly payroll trend across platform (latest 6 months)
    const trendMap = new Map<string, { label: string; gross: number; net: number; deductions: number; cycles: number }>();
    for (const p of payrollPeriods) {
      const key = `${p.year}-${String(p.month).padStart(2, '0')}`;
      const existing = trendMap.get(key) || { label: key, gross: 0, net: 0, deductions: 0, cycles: 0 };
      existing.gross += p.totalGross || 0;
      existing.net += p.totalNet || 0;
      existing.deductions += p.totalDeductions || 0;
      existing.cycles += 1;
      trendMap.set(key, existing);
    }
    const monthlyPayrollTrend = Array.from(trendMap.values())
      .sort((a, b) => a.label.localeCompare(b.label))
      .slice(-6);

    const hrmClientsCount = clientAnalytics.filter((c) => c.hrmEnabled).length;
    const totalActiveStaff = employees.filter((e) => e.status === 'ACTIVE').length;
    const finalizedCycles = payrollPeriods.filter((p) => p.status === 'FINALIZED').length;

    return NextResponse.json({
      success: true,
      summary: {
        totalClients: clients.length,
        hrmClientsCount,
        totalEmployees: employees.length,
        totalActiveStaff,
        presentToday: todayPresentSet.size,
        pendingLeaves: pendingLeaves.length,
        openSupport: openTickets.length + openRequests.length,
        totalPayrollCycles: payrollPeriods.length,
        finalizedCycles,
        totalGrossVolume: statutorySummary.grossTotal,
        totalNetVolume: statutorySummary.netTotal,
        statutorySummary,
      },
      monthlyPayrollTrend,
      clients: clientAnalytics,
    });
  } catch (error: any) {
    console.error('Admin HRM analytics error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
