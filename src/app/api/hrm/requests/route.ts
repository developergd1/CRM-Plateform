import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { prisma, resolveEmployeeObjectId } from '@/lib/prisma';
import { sendNotification, sendMultiNotifications } from '@/lib/notifications';
import {
  getHrRequestTypes,
  getHrRequests,
  createHrRequest,
  updateHrRequestStatus,
} from '@/services/hrm/experience.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    let employeeId = searchParams.get('employeeId');
    const status = searchParams.get('status') as any;

    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      if (employeeId && employeeId !== ownEmpId && employeeId !== user.employeeProfile?.id && employeeId !== user.employeeId) {
        return NextResponse.json({ error: 'Permission denied. You can only view your own HR requests.' }, { status: 403 });
      }
      employeeId = ownEmpId || null;
    }

    const tenantContext = await getTenantContext(req);
    const [types, requests] = await Promise.all([
      getHrRequestTypes(),
      getHrRequests({
        employeeId: employeeId || undefined,
        status: status || undefined,
        tenantClientId: tenantContext?.clientDocId,
      }),
    ]);

    return NextResponse.json({
      success: true,
      types,
      requests,
    });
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

    if (body.type === 'STATUS_UPDATE') {
      if (user.role === 'EMPLOYEE') {
        return NextResponse.json({ error: 'Permission denied. Employees cannot update HR request status.' }, { status: 403 });
      }
      if (tenantContext?.clientDocId && body.requestId) {
        const reqRecord = await prisma.hrRequest.findUnique({
          where: { id: body.requestId },
          include: { employee: { select: { clientId: true } } },
        });
        if (!reqRecord || reqRecord.employee?.clientId !== tenantContext.clientDocId) {
          return NextResponse.json({ error: 'Forbidden: Cannot update HR request outside your organization' }, { status: 403 });
        }
      }

      const request = await updateHrRequestStatus(
        body.requestId,
        body.status,
        body.remarks,
        {
          id: user.id,
          fullName: user.fullName || 'HR Executive',
        }
      );

      if (request?.employeeId) {
        await sendNotification({
          recipientId: request.employeeId,
          title: `HR Request ${body.status}`,
          message: `${user.fullName || 'HR'} marked your request ${request.reqNumber} ("${request.subject}") as ${body.status}.${body.remarks ? ` Note: ${body.remarks}` : ''}`,
          category: 'WORKFORCE',
          entityType: 'HR_REQUEST',
          entityId: request.id,
          actionUrl: '/employee?tab=helpdesk',
        });
      }
      return NextResponse.json({ success: true, request });
    }

    // Default: Create Request
    let targetEmployeeId = body.employeeId || user.employeeProfile?.id || user.employeeId;
    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      if (body.employeeId && body.employeeId !== ownEmpId && body.employeeId !== user.employeeProfile?.id && body.employeeId !== user.employeeId) {
        return NextResponse.json({ error: 'Permission denied. You cannot submit HR requests for another employee.' }, { status: 403 });
      }
      targetEmployeeId = ownEmpId;
    }

    const finalTitle = (body.title || body.subject || '').trim();
    let finalRequestTypeId = body.requestTypeId;
    if (!finalRequestTypeId) {
      const availableTypes = await getHrRequestTypes();
      const matched = body.requestType
        ? availableTypes.find(
            (t: any) =>
              t.code === body.requestType ||
              t.name?.toLowerCase().includes(String(body.requestType).toLowerCase().replace(/_/g, ' '))
          )
        : null;
      finalRequestTypeId = matched?.id || availableTypes[0]?.id;
    }

    if (!targetEmployeeId || !finalRequestTypeId || !finalTitle) {
      return NextResponse.json({ error: 'Missing employeeId, requestTypeId, or title' }, { status: 400 });
    }
    if (tenantContext?.clientDocId && !(await assertEmployeeInTenant(targetEmployeeId, tenantContext.clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Target employee does not belong to your organization' }, { status: 403 });
    }

    const request = await createHrRequest(
      {
        employeeId: targetEmployeeId,
        requestTypeId: finalRequestTypeId,
        title: finalTitle,
        description: body.description || body.title,
        attachmentUrl: body.attachmentUrl,
      } as any,
      {
        id: user.id,
        fullName: user.fullName || 'Employee',
      }
    );

    const resolvedEmpId = await resolveEmployeeObjectId(targetEmployeeId) || targetEmployeeId;
    const empRecord = await prisma.employee.findUnique({
      where: { id: resolvedEmpId },
      select: { fullName: true, employeeId: true, clientId: true },
    });

    await sendMultiNotifications([empRecord?.clientId, 'ADMIN'], {
      title: `New HR Request from ${empRecord?.fullName || user.fullName || 'Employee'}`,
      message: `${empRecord?.fullName || 'Employee'} (${empRecord?.employeeId || ''}) submitted ${request.reqNumber}: "${finalTitle}"`,
      category: 'WORKFORCE',
      entityType: 'HR_REQUEST',
      entityId: request.id,
      actionUrl: '/client?tab=hrm-helpdesk',
    });

    return NextResponse.json({ success: true, request }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
