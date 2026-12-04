import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { ensureDefaultLeaveTypes } from '@/services/hrm/leave.service';
import { ensureDefaultSalaryComponentsAndStructures, createPayrollPeriod } from '@/services/hrm/payroll.service';
import { ensureDefaultStatutoryRules } from '@/services/hrm/statutory.service';
import { ensureDefaultPerformanceCycle } from '@/services/hrm/performance.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { checkModuleAccess, getTenantContext } = await import('@/lib/tenant');
    const moduleForbidden = checkModuleAccess(user, 'HRM');
    if (moduleForbidden) return moduleForbidden;

    const tenantContext = await getTenantContext(req);
    const targetClientId = tenantContext?.clientDocId || null;

    await Promise.all([
      ensureDefaultLeaveTypes(),
      ensureDefaultSalaryComponentsAndStructures(),
      ensureDefaultStatutoryRules(),
      ensureDefaultPerformanceCycle(),
    ]);

    const todayStr = new Date().toISOString().split('T')[0];

    const baseEmployeeFilter: any = {
      employeeId: { not: 'GI-EMP-000001' },
      ...(targetClientId ? { clientId: targetClientId } : (tenantContext?.isAdmin ? {} : { clientId: null })),
    };

    const activeEmployeeFilter: any = {
      ...baseEmployeeFilter,
      status: 'ACTIVE',
    };

    const attendanceFilter: any = {
      date: todayStr,
      ...(targetClientId ? { employee: { clientId: targetClientId } } : {}),
    };

    const [
      totalEmployees,
      activeEmployees,
      todayPresent,
      todayLate,
      todayOnLeave,
      pendingLeaveRequests,
      activeGoals,
      pendingReviews,
      pendingAdjustments,
      pendingAppraisals,
      openJobs,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.employee.count({ where: baseEmployeeFilter }),
      prisma.employee.count({ where: activeEmployeeFilter }),
      prisma.attendance.count({ where: { ...attendanceFilter, status: 'PRESENT' } }),
      prisma.attendance.count({ where: { ...attendanceFilter, status: 'LATE' } }),
      prisma.attendance.count({ where: { ...attendanceFilter, status: { in: ['ON_LEAVE', 'HALF_DAY'] } } }),
      prisma.leaveRequest.count({
        where: {
          status: 'PENDING',
          ...(targetClientId ? { employee: { clientId: targetClientId } } : {}),
        },
      }),
      prisma.goal.count({
        where: {
          status: 'IN_PROGRESS',
          ...(targetClientId ? { employee: { clientId: targetClientId } } : {}),
        },
      }),
      prisma.performanceReview.count({
        where: {
          status: { in: ['PENDING_SELF', 'PENDING_MANAGER'] },
          ...(targetClientId ? { employee: { clientId: targetClientId } } : {}),
        },
      }),
      prisma.payrollAdjustment.count({
        where: {
          status: 'PENDING',
          ...(targetClientId ? { employee: { clientId: targetClientId } } : {}),
        },
      }),
      prisma.pmsAppraisal.count({
        where: {
          status: 'PENDING',
          ...(targetClientId ? { employee: { clientId: targetClientId } } : {}),
        },
      }),
      prisma.jobOpening.count({ where: { status: 'OPEN' } }),
      prisma.auditLog.findMany({
        where: targetClientId ? { actorUserId: user.id } : {},
        orderBy: { timestamp: 'desc' },
        take: 10,
      }),
    ]);

    // Payroll telemetry (match client-owned or client-participating periods; auto-init current month if none exist)
    const periodWhere: any = targetClientId
      ? {
          OR: [
            { clientId: targetClientId },
            { payrollRecords: { some: { employee: { clientId: targetClientId } } } },
          ],
        }
      : {};

    let latestPeriod: any = await prisma.payrollPeriod.findFirst({
      where: periodWhere,
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: {
        _count: { select: { payrollRecords: true, exceptions: true } },
        payrollRecords: targetClientId
          ? { where: { employee: { clientId: targetClientId } } }
          : false,
      },
    });

    if (!latestPeriod) {
      const now = new Date();
      latestPeriod = await createPayrollPeriod(
        now.getMonth() + 1,
        now.getFullYear(),
        { id: user.id, fullName: user.fullName || 'System' },
        targetClientId
      );
    }

    const periodRecords = Array.isArray(latestPeriod.payrollRecords) ? latestPeriod.payrollRecords : null;
    const scopedTotalEmployees = periodRecords ? periodRecords.length : (latestPeriod.totalEmployees || 0);
    const scopedTotalGross = periodRecords
      ? periodRecords.reduce((s: number, r: any) => s + (r.totalEarnings || 0), 0)
      : (latestPeriod.totalGross || 0);
    const scopedTotalDeductions = periodRecords
      ? periodRecords.reduce((s: number, r: any) => s + (r.totalDeductions || 0), 0)
      : (latestPeriod.totalDeductions || 0);
    const scopedTotalNet = periodRecords
      ? periodRecords.reduce((s: number, r: any) => s + (r.netPay || 0), 0)
      : (latestPeriod.totalNet || 0);

    const pendingExceptionsCount = latestPeriod?.id
      ? await prisma.payrollException.count({
          where: { periodId: latestPeriod.id, status: 'OPEN' },
        })
      : 0;

    const pendingApprovalsCount = pendingLeaveRequests + pendingAdjustments + pendingAppraisals;

    return NextResponse.json({
      success: true,
      metrics: {
        totalEmployees,
        totalHeadcount: totalEmployees,
        activeEmployees,
        presentToday: todayPresent + todayLate,
        lateToday: todayLate,
        onLeave: todayOnLeave,
        pendingLeaveRequests,
        pendingLeaves: pendingLeaveRequests,
        openJobs,
        payrollStatus: latestPeriod?.status || 'NO_PERIOD',
        currentPayrollPeriod: latestPeriod?.periodCode || 'N/A',
        pendingPayrollExceptions: pendingExceptionsCount,
        pendingApprovals: pendingApprovalsCount,
        activeGoals,
        pendingPerformanceReviews: pendingReviews,
        attendanceRate: activeEmployees > 0 ? Math.round(((todayPresent + todayLate) / activeEmployees) * 100) : 0,
      },
      latestPayroll: latestPeriod ? {
        ...latestPeriod,
        recordsCount: scopedTotalEmployees,
        totalGrossPay: scopedTotalGross,
        totalDeductions: scopedTotalDeductions,
        totalNetPay: scopedTotalNet,
        pendingExceptions: pendingExceptionsCount,
      } : null,
      recentActivities: recentAuditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        resource: l.entityType,
        details: l.reason || `${l.action} on ${l.entityType}`,
        createdAt: l.timestamp,
      })),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
