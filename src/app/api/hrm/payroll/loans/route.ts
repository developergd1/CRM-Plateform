import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';
import { getTenantContext, checkModuleAccess, assertEmployeeInTenant } from '@/lib/tenant';
import { getEmployeeLoans, createEmployeeLoan } from '@/services/hrm/payroll.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const moduleForbidden = checkModuleAccess(user, 'HRM');
    if (moduleForbidden) return moduleForbidden;

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const employeeId = (isAdminOrHR(user.role) || user.role === 'CLIENT')
      ? searchParams.get('employeeId') || undefined
      : user.employeeProfile?.id || user.employeeId;

    const loans = await getEmployeeLoans(employeeId || undefined, tenantContext?.clientDocId);
    return NextResponse.json({ success: true, loans });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Forbidden: Only HR, Client, or administrators can disburse loans' }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    if (!body.employeeId || !body.principalAmount || !body.monthlyInstallment || !body.totalInstallments) {
      return NextResponse.json({ error: 'Missing required loan fields' }, { status: 400 });
    }
    if (tenantContext?.clientDocId && !(await assertEmployeeInTenant(body.employeeId, tenantContext.clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
    }

    const loan = await createEmployeeLoan(
      {
        employeeId: body.employeeId,
        principalAmount: Number(body.principalAmount),
        monthlyInstallment: Number(body.monthlyInstallment),
        totalInstallments: Number(body.totalInstallments),
        purpose: body.purpose,
      },
      {
        id: user.id,
        fullName: user.fullName || 'Payroll Admin',
      }
    );

    if (loan?.employeeId) {
      const { sendNotification } = await import('@/lib/notifications');
      await sendNotification({
        recipientId: loan.employeeId,
        title: `Loan Disbursed (${loan.loanNumber})`,
        message: `A loan of ₹${loan.principalAmount.toLocaleString('en-IN')} (EMI: ₹${loan.monthlyEmi.toLocaleString('en-IN')}/mo) has been recorded on your payroll profile.`,
        category: 'WORKFORCE',
        entityType: 'PAYROLL',
        entityId: loan.id,
        actionUrl: '/employee?tab=payroll',
      });
    }

    return NextResponse.json({ success: true, loan });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
