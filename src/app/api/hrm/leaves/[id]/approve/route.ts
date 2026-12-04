import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canApproveLeave } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { approveLeaveApplication } from '@/services/hrm/leave.service';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canApproveLeave(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to approve leave' }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    if (tenantContext?.clientDocId) {
      const leaveApp = await prisma.leaveRequest.findUnique({
        where: { id: params.id },
        include: { employee: { select: { clientId: true } } },
      });
      if (!leaveApp || leaveApp.employee?.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Leave request does not belong to your organization' }, { status: 403 });
      }
    }

    const body = await req.json();
    const decision = body.decision === 'REJECT' || body.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const remarks = body.remarks || body.comment || '';

    const updated = await approveLeaveApplication(
      params.id,
      {
        id: user.id,
        fullName: user.fullName || 'Manager',
        role: user.role,
      },
      decision,
      remarks
    );

    try {
      const { notifyLeaveReviewed } = await import('@/lib/notifications');
      await notifyLeaveReviewed({
        leaveId: updated.id,
        status: decision,
        reviewerName: user.fullName || user.companyName || 'Manager',
        employeeId: updated.employeeId,
      });
    } catch (e) {
      console.error('Failed to send leave review notification:', e);
    }

    return NextResponse.json({
      success: true,
      application: updated,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
