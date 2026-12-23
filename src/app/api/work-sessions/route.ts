import { NextRequest, NextResponse } from 'next/server';
import { prisma, getEmployeeLookup } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { sanitizeError } from '@/lib/api-guard';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (isAdmin(user.role) && !hasAdminPermission(user, 'workforce-live')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'workforce-live'" }, { status: 403 });
    }

    const searchParams = req.nextUrl.searchParams;
    const requestedEmployeeId = searchParams.get('employeeId');
    const tenantContext = await getTenantContext(req);

    const where: any = {};

    if (user.role === 'EMPLOYEE') {
      const ownEmp = await prisma.employee.findFirst({
        where: {
          OR: [
            { userId: user.id },
            ...(user.employeeId ? [{ employeeId: user.employeeId }] : []),
          ],
        },
        select: { id: true, employeeId: true },
      });
      if (!ownEmp) {
        return NextResponse.json({ success: true, sessions: [] });
      }
      if (requestedEmployeeId && requestedEmployeeId !== ownEmp.id && requestedEmployeeId !== ownEmp.employeeId) {
        return NextResponse.json({ error: 'Forbidden: You can only view your own work sessions' }, { status: 403 });
      }
      where.employeeId = ownEmp.id;
    } else if (user.role === 'CLIENT') {
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
      }
      if (requestedEmployeeId) {
        if (!(await assertEmployeeInTenant(requestedEmployeeId, tenantContext.clientDocId))) {
          return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
        }
        const emp = await prisma.employee.findFirst({ where: getEmployeeLookup(requestedEmployeeId), select: { id: true } });
        if (!emp) return NextResponse.json({ success: true, sessions: [] });
        where.employeeId = emp.id;
      } else {
        where.employee = { clientId: tenantContext.clientDocId };
      }
    } else if (requestedEmployeeId) {
      const emp = await prisma.employee.findFirst({ where: getEmployeeLookup(requestedEmployeeId), select: { id: true } });
      if (!emp) return NextResponse.json({ success: true, sessions: [] });
      where.employeeId = emp.id;
    }

    const sessions = await prisma.workSession.findMany({
      where,
      include: {
        employee: {
          select: {
            employeeId: true,
            fullName: true,
            designation: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: { loginTimestamp: 'desc' },
      take: 50,
    });

    return NextResponse.json({ success: true, sessions });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch work sessions');
  }
}

/**
 * Heartbeat ping from frontend tracking active platform interaction.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Only track work sessions for regular employees (never for ADMIN or CLIENT)
    if (user.role !== 'EMPLOYEE' || user.employeeId === 'GI-EMP-000001') {
      return NextResponse.json({ success: true, message: 'Sessions only recorded for employees' });
    }

    const emp = await prisma.employee.findFirst({
      where: {
        OR: [
          { userId: user.id },
          ...(user.employeeId ? [{ employeeId: user.employeeId }] : []),
        ],
      },
    });
    if (!emp) return NextResponse.json({ success: true, message: 'Employee record not found' });

    const todayStr = new Date().toISOString().split('T')[0];
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);

    const latestSession = await prisma.workSession.findFirst({
      where: {
        employeeId: emp.id,
        status: 'ACTIVE',
        loginTimestamp: { gte: todayStart },
      },
      orderBy: { loginTimestamp: 'desc' },
    });

    if (latestSession) {
      const now = new Date();
      const sessionDurationSec = Math.round((now.getTime() - new Date(latestSession.loginTimestamp).getTime()) / 1000);
      
      await prisma.workSession.update({
        where: { id: latestSession.id },
        data: {
          sessionDurationSec,
          activeSeconds: latestSession.activeSeconds + 30, // 30 sec increment per heartbeat
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
