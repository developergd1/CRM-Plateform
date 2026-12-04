import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';
import { getTenantContext, checkModuleAccess, assertEmployeeInTenant } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import {
  getReimbursementClaims,
  submitReimbursementClaim,
  approveReimbursementClaim,
} from '@/services/hrm/payroll.service';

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

    const claims = await getReimbursementClaims({
      employeeId: employeeId || undefined,
      status: (searchParams.get('status') as any) || undefined,
      clientId: tenantContext?.clientDocId,
    });

    return NextResponse.json({ success: true, claims });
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

    const tenantContext = await getTenantContext(req);
    const body = await req.json();

    if (body.type === 'APPROVE' || body.type === 'REJECT') {
      if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      if (tenantContext?.clientDocId && body.claimId) {
        const existingClaim = await prisma.reimbursementClaim.findUnique({
          where: { id: body.claimId },
          include: { employee: { select: { clientId: true } } },
        });
        if (!existingClaim || existingClaim.employee?.clientId !== tenantContext.clientDocId) {
          return NextResponse.json({ error: 'Forbidden: Claim does not belong to your organization' }, { status: 403 });
        }
      }

      const claim = await approveReimbursementClaim(
        body.claimId,
        {
          id: user.id,
          fullName: user.fullName || 'Admin',
        },
        body.type === 'APPROVE' ? 'APPROVED' : 'REJECTED'
      );

      if (claim?.employeeId) {
        const { sendNotification } = await import('@/lib/notifications');
        await sendNotification({
          recipientId: claim.employeeId,
          title: `Reimbursement ${claim.status}`,
          message: `Your reimbursement claim (${claim.claimNumber}) for ₹${claim.amount.toLocaleString('en-IN')} was ${claim.status.toLowerCase()} by ${user.fullName || 'HR'}.`,
          category: 'WORKFORCE',
          entityType: 'PAYROLL',
          entityId: claim.id,
          actionUrl: '/employee?tab=payroll',
        });
      }

      return NextResponse.json({ success: true, claim });
    }

    // Default: Submit Claim
    const ownEmpId = user.employeeProfile?.id || user.employeeId;
    if (user.role === 'EMPLOYEE' && body.employeeId && body.employeeId !== ownEmpId && body.employeeId !== user.employeeProfile?.id && body.employeeId !== user.employeeId) {
      return NextResponse.json({ error: 'Forbidden: You can only submit reimbursement claims for yourself.' }, { status: 403 });
    }
    const targetEmpId = user.role === 'EMPLOYEE' ? ownEmpId : (body.employeeId || ownEmpId);
    const amountNum = Number(body.amount);
    if (!targetEmpId || !body.title || !Number.isFinite(amountNum) || amountNum <= 0) {
      return NextResponse.json({ error: 'Valid employeeId, title, and positive amount are required' }, { status: 400 });
    }
    if (tenantContext?.clientDocId && !(await assertEmployeeInTenant(targetEmpId, tenantContext.clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
    }

    const claim = await submitReimbursementClaim(
      {
        employeeId: targetEmpId,
        category: body.category || 'TRAVEL',
        title: body.title,
        amount: Number(body.amount),
        receiptUrl: body.receiptUrl,
        claimDate: body.claimDate || new Date().toISOString(),
      },
      {
        id: user.id,
        fullName: user.fullName || 'Employee',
      }
    );

    try {
      const empRecord = await prisma.employee.findUnique({
        where: { id: claim.employeeId },
        select: { fullName: true, clientId: true },
      });
      const { sendMultiNotifications } = await import('@/lib/notifications');
      await sendMultiNotifications([empRecord?.clientId, 'ADMIN'], {
        title: `New Reimbursement Claim (${claim.claimNumber})`,
        message: `${empRecord?.fullName || 'Employee'} submitted a ${claim.category} claim of ₹${claim.amount.toLocaleString('en-IN')}.`,
        category: 'WORKFORCE',
        entityType: 'PAYROLL',
        entityId: claim.id,
        actionUrl: '/client?tab=hrm-payroll',
      });
    } catch {}

    return NextResponse.json({ success: true, claim });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
