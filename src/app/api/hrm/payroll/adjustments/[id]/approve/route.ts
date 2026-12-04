import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { reviewPayrollAdjustment } from '@/services/hrm/adjustment.service';
import { sendNotification } from '@/lib/notifications';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Forbidden: Approving payroll adjustments requires Admin, HR, or Client role' }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    if (tenantContext?.clientDocId) {
      const adj = await prisma.payrollAdjustment.findUnique({
        where: { id: params.id },
        include: { employee: { select: { clientId: true } } },
      });
      if (!adj || adj.employee?.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Adjustment does not belong to your organization' }, { status: 403 });
      }
    }

    const body = await req.json();
    const { decision, remarks } = body;

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return NextResponse.json({ error: 'Invalid decision: must be APPROVED or REJECTED' }, { status: 400 });
    }

    const adjustment = await reviewPayrollAdjustment(params.id, decision, user, remarks);
    if (adjustment?.employeeId) {
      await sendNotification({
        recipientId: adjustment.employeeId,
        title: `Payroll ${adjustment.type} ${decision}`,
        message: `Your ${adjustment.type} adjustment of ₹${adjustment.amount.toLocaleString('en-IN')} (${adjustment.effectivePeriodCode}) was ${decision.toLowerCase()}.`,
        category: 'WORKFORCE',
        entityType: 'PAYROLL',
        entityId: adjustment.id,
        actionUrl: '/employee?tab=payroll',
      });
    }
    return NextResponse.json({ success: true, adjustment });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
