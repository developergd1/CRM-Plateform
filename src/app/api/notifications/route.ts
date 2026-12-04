import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR, isManagerOrAbove } from '@/lib/rbac';

import { isValidObjectId } from '@/lib/prisma';

async function resolveUserRecipientIds(user: any): Promise<string[]> {
  const ids = new Set<string>();

  if (!user) return [];

  // Always include the user's own Auth User ID if valid ObjectId
  if (isValidObjectId(user.id)) {
    ids.add(user.id);
  }

  // 1. Direct Employee Profile (for EMPLOYEE, ADMIN, etc.)
  if (user.employeeProfile?.id && isValidObjectId(user.employeeProfile.id)) {
    ids.add(user.employeeProfile.id);
  }

  if (user.role === 'EMPLOYEE' || isAdminOrHR(user.role) || isManagerOrAbove(user.role)) {
    const emp = await prisma.employee.findFirst({
      where: {
        OR: [
          ...(isValidObjectId(user.id) ? [{ userId: user.id }] : []),
          ...(user.employeeId ? [{ employeeId: user.employeeId }] : []),
        ],
      },
      select: { id: true },
    });
    if (emp?.id && isValidObjectId(emp.id)) {
      ids.add(emp.id);
    }
  }

  // 2. Strictly for CLIENT role (never match employees who merely belong to a clientId)
  if (user.role === 'CLIENT') {
    const client = await prisma.client.findFirst({
      where: {
        OR: [
          ...(isValidObjectId(user.id) ? [{ userId: user.id }] : []),
          ...(user.clientId ? [{ clientId: user.clientId }] : []),
          ...(isValidObjectId(user.clientId) ? [{ id: user.clientId }] : []),
          ...(user.parentClientId ? [{ clientId: user.parentClientId }] : []),
          ...(isValidObjectId(user.parentClientId) ? [{ id: user.parentClientId }] : []),
        ],
      },
      select: { id: true },
    });
    if (client?.id && isValidObjectId(client.id)) {
      ids.add(client.id);
    }
  }

  return Array.from(ids).filter((id) => isValidObjectId(id));
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const recipientIds = await resolveUserRecipientIds(user);

    if (recipientIds.length === 0) {
      return NextResponse.json({
        success: true,
        unreadCount: 0,
        notifications: [],
      });
    }

    const [unreadCount, rawNotifications] = await Promise.all([
      prisma.notification.count({
        where: {
          recipientId: { in: recipientIds },
          isRead: false,
        },
      }),
      prisma.notification.findMany({
        where: {
          recipientId: { in: recipientIds },
        },
        take: 40,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    // Strictly sanitize actionUrl per role so no cross-portal redirects can ever happen
    const notifications = rawNotifications.map((n) => {
      let safeUrl = n.actionUrl;
      if (safeUrl) {
        if (user.role === 'EMPLOYEE') {
          if (
            safeUrl.startsWith('/client') ||
            safeUrl.startsWith('/growthIndia') ||
            safeUrl.startsWith('/workforce') ||
            safeUrl.startsWith('/tasks')
          ) {
            if (n.entityType === 'TASK') safeUrl = '/employee?tab=tasks';
            else if (n.entityType === 'LEAVE') safeUrl = '/employee?tab=leave';
            else if (n.entityType === 'ATTENDANCE' || n.entityType === 'REGULARIZATION') safeUrl = '/employee?tab=attendance';
            else if (n.entityType === 'PAYROLL') safeUrl = '/employee?tab=payroll';
            else if (n.entityType === 'HR_REQUEST' || n.entityType === 'HELPDESK') safeUrl = '/employee?tab=helpdesk';
            else safeUrl = '/employee';
          } else if (safeUrl.startsWith('/employee/attendance?tab=work-regularization')) {
            safeUrl = '/employee?tab=attendance';
          }
        } else if (user.role === 'CLIENT') {
          if (!safeUrl.startsWith('/client')) {
            if (n.entityType === 'TASK') safeUrl = '/client?tab=tasks';
            else if (n.entityType === 'LEAVE') safeUrl = '/client?tab=leave';
            else if (n.entityType === 'ATTENDANCE' || n.entityType === 'REGULARIZATION') safeUrl = '/client?tab=attendance';
            else if (n.entityType === 'PAYROLL') safeUrl = '/client?tab=hrm-payroll';
            else if (n.entityType === 'HR_REQUEST' || n.entityType === 'HELPDESK') safeUrl = '/client?tab=hrm-helpdesk';
            else if (n.entityType === 'RECRUITMENT') safeUrl = '/client?tab=hrm-recruitment';
            else if (n.entityType === 'EMPLOYEE') safeUrl = '/client?tab=employees';
            else safeUrl = '/client';
          }
        }
      }
      return { ...n, actionUrl: safeUrl };
    });

    return NextResponse.json({
      success: true,
      unreadCount,
      notifications,
    });
  } catch (error: any) {
    console.error('Error fetching notifications:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load notifications' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { id, markAllRead } = body;

    const recipientIds = await resolveUserRecipientIds(user);

    if (recipientIds.length === 0) {
      return NextResponse.json({ error: 'No recipient records found for user' }, { status: 404 });
    }

    if (markAllRead) {
      await prisma.notification.updateMany({
        where: {
          recipientId: { in: recipientIds },
          isRead: false,
        },
        data: { isRead: true, readAt: new Date() },
      });
      return NextResponse.json({ success: true, message: 'All notifications marked as read' });
    }

    if (id) {
      await prisma.notification.updateMany({
        where: {
          id,
          recipientId: { in: recipientIds },
        },
        data: { isRead: true, readAt: new Date() },
      });
      return NextResponse.json({ success: true, message: 'Notification marked as read' });
    }

    return NextResponse.json({ error: 'Provide notification id or markAllRead flag' }, { status: 400 });
  } catch (error: any) {
    console.error('Error updating notification:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update notifications' },
      { status: 500 }
    );
  }
}
