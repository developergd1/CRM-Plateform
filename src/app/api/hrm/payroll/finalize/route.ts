import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canFinalizePayroll, isAdmin, hasAdminPermission } from '@/lib/rbac';
import { checkModuleAccess, getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { finalizePayrollPeriod } from '@/services/hrm/payroll.service';
import { sendNotification, sendMultiNotifications } from '@/lib/notifications';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canFinalizePayroll(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to finalize payroll' }, { status: 403 });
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
        return NextResponse.json({ error: 'Forbidden: Cannot finalize another organization\'s payroll' }, { status: 403 });
      }
    }

    const finalized = await finalizePayrollPeriod(body.periodId, {
      id: user.id,
      fullName: user.fullName || 'Admin',
      role: user.role,
    });

    const periodRecords = await prisma.payrollRecord.findMany({
      where: { periodId: body.periodId },
      select: { employeeId: true },
    });
    const empIds = periodRecords.map((r) => r.employeeId);
    if (empIds.length > 0) {
      await sendMultiNotifications(empIds, {
        title: `Payslip Published (${finalized.periodCode})`,
        message: `Your salary slip for ${finalized.periodCode} is now finalized and available to download.`,
        category: 'WORKFORCE',
        entityType: 'PAYROLL',
        entityId: finalized.id,
        actionUrl: '/employee?tab=payroll',
      });
    }
    if (finalized.clientId) {
      await sendNotification({
        recipientId: finalized.clientId,
        title: `Payroll Finalized (${finalized.periodCode})`,
        message: `${finalized.recordsCount} employee payslips published. Total Net: ₹${(finalized.totalNetPay || 0).toLocaleString('en-IN')}.`,
        category: 'WORKFORCE',
        entityType: 'PAYROLL',
        entityId: finalized.id,
        actionUrl: '/client?tab=hrm-payroll',
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Payroll period permanently finalized. Immutable payslips generated.',
      period: finalized,
    });
  } catch (error: any) {
    const msg = error.message || 'Internal Server Error';
    if (msg.includes('not found')) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg.toLowerCase().includes('already finalized') || msg.toLowerCase().includes('finalized')) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
