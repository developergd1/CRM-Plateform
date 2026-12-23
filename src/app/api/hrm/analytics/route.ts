import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { getTenantContext } from '@/lib/tenant';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const forbidden = requireClientOrAdmin(user, 'HRM', 'hrm-dashboard');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const requestedTenant = searchParams.get('tenantId');
    const clientDocId = tenantContext?.isAdmin
      ? (requestedTenant && requestedTenant !== 'ten-growth-india' ? requestedTenant : null)
      : (tenantContext?.clientDocId || null);

    if (!tenantContext?.isAdmin && !clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
    }

    const empWhere: any = {
      employeeId: { not: 'GI-EMP-000001' },
      status: { not: 'ARCHIVED' },
      ...(clientDocId ? { clientId: clientDocId } : {}),
    };

    const currentMonthPrefix = new Date().toISOString().slice(0, 7);

    const [
      clientRecord,
      employees,
      attendance,
      leaves,
      jobs,
      candidates,
      reviews,
      tickets,
    ] = await Promise.all([
      clientDocId ? prisma.client.findUnique({ where: { id: clientDocId }, select: { companyName: true } }) : Promise.resolve(null),
      prisma.employee.findMany({ where: empWhere, select: { id: true, departmentName: true, status: true } }),
      prisma.attendance.findMany({
        where: {
          date: { startsWith: currentMonthPrefix },
          ...(clientDocId ? { employee: { clientId: clientDocId } } : {}),
        },
        select: { status: true, isLate: true, totalWorkMinutes: true },
      }),
      prisma.leaveRequest.findMany({
        where: clientDocId ? { employee: { clientId: clientDocId } } : {},
        select: { status: true },
      }),
      prisma.jobOpening.findMany({
        where: {
          status: 'OPEN',
          ...(clientDocId ? { requisition: { requestedById: user.id } } : {}),
        },
        select: { id: true, requisition: { select: { headcount: true } } },
      }),
      prisma.candidate.findMany({
        where: clientDocId ? { opening: { requisition: { requestedById: user.id } } } : {},
        select: { stage: true },
      }),
      prisma.performanceReview.findMany({
        where: {
          finalRating: { not: null },
          ...(clientDocId ? { employee: { clientId: clientDocId } } : {}),
        },
        select: { finalRating: true },
      }),
      prisma.helpdeskTicket.findMany({
        where: clientDocId ? { employee: { clientId: clientDocId } } : {},
        select: { status: true },
      }),
    ]);

    const deptDistribution: Record<string, number> = {};
    for (const e of employees) {
      const d = (e.departmentName || 'General Operations').trim();
      deptDistribution[d] = (deptDistribution[d] || 0) + 1;
    }

    const funnel = {
      applied: candidates.length,
      screening: candidates.filter((c) => c.stage === 'SCREENING').length,
      interview: candidates.filter((c) => c.stage === 'TECHNICAL_INTERVIEW' || c.stage === 'MANAGEMENT_ROUND').length,
      offered: candidates.filter((c) => c.stage === 'OFFER_MADE').length,
      hired: candidates.filter((c) => c.stage === 'HIRED').length,
    };

    const presentOrLate = attendance.filter((a) => ['PRESENT', 'LATE', 'WFH', 'HALF_DAY'].includes(a.status));
    const onTimeCount = presentOrLate.filter((a) => !a.isLate && a.status !== 'LATE').length;
    const punctualityPct = presentOrLate.length > 0 ? Math.round((onTimeCount / presentOrLate.length) * 1000) / 10 : 0;
    const totalMinutes = attendance.reduce((s, a) => s + (a.totalWorkMinutes || 0), 0);
    const avgDailyHoursNum = attendance.length > 0 ? Math.round((totalMinutes / attendance.length / 60) * 10) / 10 : 0;
    const avgReviewRating = reviews.length > 0
      ? Math.round((reviews.reduce((s, r) => s + (r.finalRating || 0), 0) / reviews.length) * 10) / 10
      : 0;

    return NextResponse.json({
      success: true,
      tenantName: clientRecord?.companyName || 'Growth India Technologies (Internal)',
      metrics: {
        totalHeadcount: employees.filter((e) => e.status === 'ACTIVE').length,
        departmentsCount: Object.keys(deptDistribution).length,
        openPositions: jobs.reduce((acc, j) => acc + (j.requisition?.headcount || 1), 0),
        activeCandidates: candidates.length,
        attendancePunctuality: `${punctualityPct}%`,
        avgDailyHours: `${avgDailyHoursNum} hrs`,
        pendingLeaves: leaves.filter((l) => l.status === 'PENDING').length,
        resolvedTickets: tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length,
        openTickets: tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length,
        deptDistribution: Object.entries(deptDistribution).map(([name, value]) => ({ name, value })),
        recruitmentFunnel: funnel,
        goalsAverageScore: avgReviewRating,
      },
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch HRM analytics');
  }
}
