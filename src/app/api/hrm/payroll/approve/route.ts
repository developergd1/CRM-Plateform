import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canApprovePayroll, isAdmin, hasAdminPermission } from '@/lib/rbac';
import { checkModuleAccess, getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { approvePayrollPeriod } from '@/services/hrm/payroll.service';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canApprovePayroll(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to approve payroll' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'payroll_admin')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'payroll_admin'" }, { status: 403 });
    }

    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    if (!body.periodId) {
      return NextResponse.json({ error: 'Missing periodId' }, { status: 400 });
    }

    if (!tenantContext?.isAdmin) {
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
      }
      const existingPeriod = await prisma.payrollPeriod.findUnique({
        where: { id: body.periodId },
        select: { clientId: true },
      });
      if (!existingPeriod) {
        return NextResponse.json({ error: 'Payroll period not found' }, { status: 404 });
      }
      if (existingPeriod.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Cannot approve another organization\'s payroll' }, { status: 403 });
      }
    }

    const approved = await approvePayrollPeriod(
      body.periodId,
      {
        id: user.id,
        fullName: user.fullName || 'Admin',
        role: user.role,
      },
      body.remarks
    );

    return NextResponse.json({
      success: true,
      message: 'Payroll period approved successfully',
      period: approved,
    });
  } catch (error: any) {
    const msg = error.message || 'Internal Server Error';
    if (msg.includes('not found')) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg.toLowerCase().includes('finalized') || msg.toLowerCase().includes('already approved')) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
