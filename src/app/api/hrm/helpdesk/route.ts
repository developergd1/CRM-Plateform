import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { checkModuleAccess, getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { isAdmin, hasAdminPermission } from '@/lib/rbac';
import { sanitizeError } from '@/lib/api-guard';
import { prisma, resolveEmployeeObjectId } from '@/lib/prisma';
import { sendNotification, sendMultiNotifications } from '@/lib/notifications';
import {
  getHelpdeskTickets,
  createHelpdeskTicket,
  addHelpdeskComment,
  updateHelpdeskStatus,
} from '@/services/hrm/experience.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { checkModuleAccess } = await import('@/lib/tenant');
    const moduleForbidden = checkModuleAccess(user, 'HRM');
    if (moduleForbidden) return moduleForbidden;
    if (isAdmin(user.role) && !hasAdminPermission(user, 'hrm-helpdesk')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'hrm-helpdesk'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const targetClientId = tenantContext?.clientDocId;

    const { searchParams } = new URL(req.url);
    let employeeId = searchParams.get('employeeId');
    const status = searchParams.get('status') as any;

    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      if (!ownEmpId) {
        return NextResponse.json({ success: true, tickets: [] });
      }
      employeeId = ownEmpId;
    }

    const tickets = await getHelpdeskTickets({
      employeeId: employeeId || undefined,
      status: status || undefined,
      tenantClientId: targetClientId,
    });

    return NextResponse.json({
      success: true,
      tickets,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to process helpdesk request');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;
    if (isAdmin(user.role) && !hasAdminPermission(user, 'hrm-helpdesk')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'hrm-helpdesk'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const body = await req.json();

    if (body.type === 'COMMENT') {
      if (!body.ticketId || !body.comment) {
        return NextResponse.json({ error: 'Missing ticketId or comment' }, { status: 400 });
      }
      if (user.role === 'EMPLOYEE') {
        const ownEmpId = user.employeeProfile?.id || user.employeeId;
        const t = await prisma.helpdeskTicket.findUnique({
          where: { id: body.ticketId },
          select: { employeeId: true },
        });
        if (!t || !ownEmpId || t.employeeId !== ownEmpId) {
          return NextResponse.json({ error: 'Forbidden: You can only comment on your own tickets' }, { status: 403 });
        }
      } else if (tenantContext?.clientDocId) {
        const t = await prisma.helpdeskTicket.findUnique({
          where: { id: body.ticketId },
          include: { employee: { select: { clientId: true } } },
        });
        if (!t || t.employee?.clientId !== tenantContext.clientDocId) {
          return NextResponse.json({ error: 'Forbidden: Ticket does not belong to your organization' }, { status: 403 });
        }
      }

      const comment = await addHelpdeskComment(
        body.ticketId,
        body.comment,
        {
          id: user.id,
          fullName: user.fullName || 'User',
          role: user.role,
        }
      );

      const tDoc = await prisma.helpdeskTicket.findUnique({
        where: { id: body.ticketId },
        include: { employee: { select: { id: true, fullName: true, clientId: true } } },
      });
      if (tDoc) {
        if (user.role === 'EMPLOYEE') {
          await sendMultiNotifications([tDoc.employee?.clientId, 'ADMIN'], {
            title: `Ticket Reply from ${tDoc.employee?.fullName || 'Employee'}`,
            message: `${tDoc.ticketNumber}: "${body.comment.slice(0, 120)}"`,
            category: 'WORKFORCE',
            entityType: 'HELPDESK',
            entityId: tDoc.id,
            actionUrl: '/client?tab=hrm-helpdesk',
          });
        } else {
          await sendNotification({
            recipientId: tDoc.employeeId,
            title: `HR Reply on ${tDoc.ticketNumber}`,
            message: `${user.fullName || 'HR'} replied: "${body.comment.slice(0, 120)}"`,
            category: 'WORKFORCE',
            entityType: 'HELPDESK',
            entityId: tDoc.id,
            actionUrl: '/employee?tab=helpdesk',
          });
        }
      }

      return NextResponse.json({ success: true, comment });
    }

    if (body.type === 'STATUS_UPDATE') {
      if (user.role === 'EMPLOYEE' || (!isAdmin(user.role) && user.role !== 'CLIENT')) {
        return NextResponse.json({ error: 'Permission denied. Employees cannot change ticket status.' }, { status: 403 });
      }

      if (!body.ticketId || !body.status) {
        return NextResponse.json({ error: 'Missing ticketId or status' }, { status: 400 });
      }
      if (tenantContext?.clientDocId) {
        const t = await prisma.helpdeskTicket.findUnique({
          where: { id: body.ticketId },
          include: { employee: { select: { clientId: true } } },
        });
        if (!t || t.employee?.clientId !== tenantContext.clientDocId) {
          return NextResponse.json({ error: 'Forbidden: Ticket does not belong to your organization' }, { status: 403 });
        }
      }

      const ticket = await updateHelpdeskStatus(
        body.ticketId,
        body.status,
        {
          id: user.id,
          fullName: user.fullName || 'Staff',
        }
      );

      return NextResponse.json({ success: true, ticket });
    }

    // Default: Create Ticket
    let targetEmployeeId = body.employeeId || user.employeeProfile?.id || user.employeeId;
    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      if (body.employeeId && body.employeeId !== ownEmpId && body.employeeId !== user.employeeProfile?.id && body.employeeId !== user.employeeId) {
        return NextResponse.json({ error: 'Permission denied. You cannot create tickets for another employee.' }, { status: 403 });
      }
      targetEmployeeId = ownEmpId;
    }

    if (!targetEmployeeId || !body.subject || !body.description) {
      return NextResponse.json({ error: 'Missing employeeId, subject, or description' }, { status: 400 });
    }
    if (tenantContext?.clientDocId && !(await assertEmployeeInTenant(targetEmployeeId, tenantContext.clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
    }

    const ticket = await createHelpdeskTicket(
      {
        employeeId: targetEmployeeId,
        category: body.category || 'GENERAL',
        subject: body.subject,
        description: body.description,
        priority: body.priority || 'MEDIUM',
      },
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
      title: `New Helpdesk Ticket from ${empRecord?.fullName || user.fullName || 'Employee'}`,
      message: `${empRecord?.fullName || 'Employee'} (${empRecord?.employeeId || ''}) opened ${ticket.ticketNumber}: "${body.subject}"`,
      category: 'WORKFORCE',
      entityType: 'HELPDESK',
      entityId: ticket.id,
      actionUrl: '/client?tab=hrm-helpdesk',
    });

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    return sanitizeError(error, 'Failed to process helpdesk request');
  }
}
