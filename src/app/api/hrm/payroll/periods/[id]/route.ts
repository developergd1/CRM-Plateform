import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getTenantContext } from '@/lib/tenant';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { hasAdminPermission } from '@/lib/rbac';
import { getPayrollPeriodDetail } from '@/services/hrm/payroll.service';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const forbidden = requireClientOrAdmin(user, 'HRM', 'payroll_admin');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    if (!tenantContext?.isAdmin && !tenantContext?.clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Tenant context missing' }, { status: 403 });
    }
    const period = await getPayrollPeriodDetail(params.id, tenantContext?.clientDocId);
    if (!period) {
      return NextResponse.json({ error: 'Payroll period not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, period });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch payroll period');
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if ((user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') || !hasAdminPermission(user, 'payroll_admin')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { prisma } = await import('@/lib/prisma');
    const period = await prisma.payrollPeriod.findUnique({
      where: { id: params.id },
    });

    if (!period) {
      return NextResponse.json({ error: 'Payroll period not found' }, { status: 404 });
    }

    if (period.status === 'FINALIZED') {
      return NextResponse.json(
        { error: 'Cannot delete a finalized and locked payroll period. Finalized payrolls are immutable.' },
        { status: 400 }
      );
    }

    await prisma.payrollRecord.deleteMany({ where: { periodId: params.id } });
    await prisma.payrollPeriod.delete({ where: { id: params.id } });

    return NextResponse.json({ success: true, message: 'Draft period deleted' });
  } catch (error) {
    return sanitizeError(error, 'Failed to delete payroll period');
  }
}
