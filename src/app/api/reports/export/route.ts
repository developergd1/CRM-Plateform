import { NextRequest, NextResponse } from 'next/server';
import { prisma, getClientLookup } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { getTenantContext } from '@/lib/tenant';
import { requireClientOrAdmin, requireAdminAccess, sanitizeCsvCell, sanitizeError } from '@/lib/api-guard';
import { calculateTimesheets } from '@/lib/services/ems-service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return new NextResponse('Unauthorized', { status: 401 });

    const forbidden = requireClientOrAdmin(user, undefined, 'reports');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const type = (searchParams.get('type') || 'EMPLOYEES').toUpperCase();
    const clientIdParam = tenantContext?.isAdmin ? (searchParams.get('clientId') || undefined) : (tenantContext?.clientDocId || undefined);
    const month = searchParams.get('month') || new Date().toISOString().substring(0, 7);

    if (user.role === 'CLIENT' && !tenantContext?.clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
    }

    let resolvedClientDocId: string | null = tenantContext?.isAdmin ? null : (tenantContext?.clientDocId || null);
    if (tenantContext?.isAdmin && clientIdParam && clientIdParam !== 'ALL') {
      const client = await prisma.client.findFirst({ where: getClientLookup(clientIdParam), select: { id: true } });
      resolvedClientDocId = client?.id || null;
    }

    let csvContent = '';
    const filename = `GrowthIndia_${type}_${new Date().toISOString().split('T')[0]}.csv`;

    const buildCsv = (headers: string[], rows: unknown[][]) =>
      [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.map(sanitizeCsvCell).join(','))].join('\n');

    if (type === 'EMPLOYEES') {
      const empWhere: any = {
        employeeId: { not: 'GI-EMP-000001' },
        ...(resolvedClientDocId ? { clientId: resolvedClientDocId } : {}),
      };

      const employees = await prisma.employee.findMany({
        where: empWhere,
        include: { client: true, user: true },
        orderBy: { employeeId: 'asc' },
      });

      const headers = ['Employee ID', 'Full Name', 'Company / Client', 'Department', 'Designation', 'Employment Type', 'Mobile', 'Email', 'Shift Start', 'Shift End', 'Joining Date', 'Status', 'Account Status', 'Created At'];
      const rows = employees.map((e) => [
        e.employeeId,
        e.fullName,
        e.client?.companyName || 'Internal',
        e.departmentName || 'General',
        e.designation,
        e.employmentType,
        e.phone,
        e.personalEmail || e.user?.email || '',
        e.shiftStartTime,
        e.shiftEndTime,
        new Date(e.joiningDate).toISOString().split('T')[0],
        e.status,
        e.user?.isSuspended ? 'SUSPENDED' : e.isBlocked ? 'BLOCKED' : e.user?.isActive === false ? 'DEACTIVATED' : 'ACTIVE',
        new Date(e.createdAt).toISOString().split('T')[0],
      ]);

      csvContent = buildCsv(headers, rows);
    } else if (type === 'ATTENDANCE') {
      const attendances = await prisma.attendance.findMany({
        where: {
          date: { startsWith: month },
          ...(resolvedClientDocId ? { employee: { clientId: resolvedClientDocId } } : {}),
        },
        include: {
          employee: {
            select: { employeeId: true, fullName: true, designation: true, client: { select: { companyName: true } } },
          },
        },
        orderBy: [{ date: 'asc' }, { employeeId: 'asc' }],
        take: 2000,
      });

      const headers = ['Date', 'Employee ID', 'Name', 'Client', 'Designation', 'Status', 'Late', 'Work Minutes', 'Break Minutes', 'Overtime Minutes', 'Remarks'];
      const rows = attendances.map((a) => [
        a.date,
        a.employee.employeeId,
        a.employee.fullName,
        a.employee.client?.companyName || 'Internal',
        a.employee.designation,
        a.status,
        a.isLate ? 'YES' : 'NO',
        a.totalWorkMinutes,
        a.totalBreakMinutes,
        a.overtimeMinutes,
        a.remarks || '',
      ]);

      csvContent = buildCsv(headers, rows);
    } else if (type === 'TIMESHEETS') {
      const timesheets = await calculateTimesheets({
        periodType: 'MONTHLY',
        periodIdentifier: month,
        clientId: resolvedClientDocId || undefined,
      });

      const headers = ['Timesheet ID', 'Employee ID', 'Name', 'Client', 'Department', 'Period', 'Scheduled Hours', 'Worked Hours', 'Break Hours', 'Overtime Hours', 'Approved Hours', 'Missing Punches', 'Status'];
      const rows = timesheets.map((t) => [
        t.timesheetId,
        t.employeeDisplayId,
        t.employeeName,
        t.clientName || '',
        t.department,
        t.periodIdentifier,
        t.scheduledHours,
        t.workedHours,
        t.breakHours,
        t.overtimeHours,
        t.approvedHours,
        t.missingPunchesCount,
        t.status,
      ]);

      csvContent = buildCsv(headers, rows);
    } else if (type === 'LEAVES') {
      const leaves = await prisma.leaveRequest.findMany({
        where: resolvedClientDocId ? { employee: { clientId: resolvedClientDocId } } : {},
        include: {
          employee: {
            select: { employeeId: true, fullName: true, client: { select: { companyName: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });

      const headers = ['Leave ID', 'Employee ID', 'Name', 'Client', 'Leave Type', 'Start Date', 'End Date', 'Total Days', 'Status', 'Reason', 'Applied Date'];
      const rows = leaves.map((l) => [
        l.id,
        l.employee.employeeId,
        l.employee.fullName,
        l.employee.client?.companyName || 'Internal',
        l.leaveType,
        l.startDate,
        l.endDate,
        l.totalDays,
        l.status,
        l.reason,
        new Date(l.createdAt).toISOString().split('T')[0],
      ]);

      csvContent = buildCsv(headers, rows);
    } else if (type === 'AUDIT') {
      const auditForbidden = requireAdminAccess(user, 'security_audit');
      if (auditForbidden) return auditForbidden;

      const audits = await prisma.auditLog.findMany({
        orderBy: { timestamp: 'desc' },
        take: 1000,
      });

      const headers = ['Timestamp', 'Actor ID', 'Action', 'Entity Type', 'Entity ID', 'Status', 'IP Address', 'Reason'];
      const rows = audits.map((a) => [
        new Date(a.timestamp).toISOString(),
        a.actorEmployeeId || a.actorUserId || 'SYSTEM',
        a.action,
        a.entityType,
        a.entityId || '',
        a.status,
        a.ipAddress || '',
        a.reason || '',
      ]);

      csvContent = buildCsv(headers, rows);
    } else {
      return NextResponse.json({ error: 'Unsupported export type' }, { status: 400 });
    }

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return sanitizeError(err, 'Failed to generate export');
  }
}
