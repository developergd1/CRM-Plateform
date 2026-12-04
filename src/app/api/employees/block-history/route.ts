import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const searchParams = req.nextUrl.searchParams;
    const search = searchParams.get('search')?.toLowerCase().trim() || '';
    const actionType = searchParams.get('actionType') || '';
    const employeeId = searchParams.get('employeeId') || '';

    const where: any = {};
    const { isAdminOrHR } = await import('@/lib/rbac');
    const { getTenantContext } = await import('@/lib/tenant');

    // Role-based scoping: Employees cannot view org-wide block history; Clients see only their own employees
    if (user.role === 'EMPLOYEE') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    } else if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      if (tenantContext?.clientDocId) {
        const clientEmployees = await prisma.employee.findMany({
          where: { clientId: tenantContext.clientDocId },
          select: { id: true },
        });
        where.employeeId = { in: clientEmployees.map((e) => e.id) };
      } else {
        return NextResponse.json({ success: true, histories: [] });
      }
    } else if (isAdminOrHR(user.role)) {
      const clientIdParam = searchParams.get('clientId');
      if (clientIdParam) {
        const clientEmployees = await prisma.employee.findMany({
          where: {
            OR: [
              { clientId: clientIdParam },
              { client: { clientId: clientIdParam } },
            ],
          },
          select: { id: true },
        });
        where.employeeId = { in: clientEmployees.map((e) => e.id) };
      }
    } else {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (actionType) {
      where.actionType = actionType;
    }

    if (employeeId) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { employeeId: employeeId },
            { employee: { employeeId: employeeId } },
          ],
        },
      ];
    }

    if (search) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { reason: { contains: search } },
            { remarks: { contains: search } },
            { actionBy: { contains: search } },
            { employee: { employeeId: { contains: search } } },
            { employee: { fullName: { contains: search } } },
            { employee: { client: { companyName: { contains: search } } } },
          ],
        },
      ];
    }

    const histories = await prisma.employeeBlockHistory.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            fullName: true,
            designation: true,
            status: true,
            client: {
              select: {
                id: true,
                clientId: true,
                companyName: true,
              },
            },
          },
        },
      },
      orderBy: { actionDate: 'desc' },
    });

    return NextResponse.json({ success: true, histories });
  } catch (error: any) {
    console.error('Error fetching block history:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
