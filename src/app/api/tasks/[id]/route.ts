import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { isAdminOrHR, isManagerOrAbove } from '@/lib/rbac';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const task = await prisma.task.findUnique({
      where: { id: params.id },
      include: {
        assignedTo: { select: { id: true, fullName: true, employeeId: true, phone: true } },
        createdBy: { select: { id: true, fullName: true, employeeId: true } },
        reviewedBy: { select: { id: true, fullName: true, employeeId: true } },
        client: { select: { id: true, companyName: true, clientId: true, userId: true } },
        comments: {
          orderBy: { createdAt: 'desc' },
          include: {
            author: { select: { id: true, fullName: true } }
          }
        },
        history: {
          orderBy: { timestamp: 'desc' },
          include: {
            actor: { select: { id: true, fullName: true } }
          }
        }
      },
    });

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    // Permission check - protect against cross-tenant IDOR
    const isInternalAdmin = isAdminOrHR(user.role) || isManagerOrAbove(user.role);
    const isOwnerClient = user.role === 'CLIENT' && (
      task.clientId === user.clientId ||
      task.clientId === user.parentClientId ||
      task.client?.clientId === user.clientId ||
      task.client?.id === user.parentClientId ||
      task.client?.userId === user.id
    );
    const isAssignee =
      user.employeeProfile?.id === task.assignedToId ||
      user.employeeProfileId === task.assignedToId ||
      user.employeeId === task.assignedTo?.employeeId;

    if (!isInternalAdmin && !isOwnerClient && !isAssignee) {
      return NextResponse.json(
        { error: 'Permission denied. You can only view tasks belonging to your organization or assigned to you.' },
        { status: 403 }
      );
    }

    const enrichedComments = task.comments?.map((c: any) => {
      const metaStr = c.attachments?.find((a: string) => a.startsWith('__meta__:'));
      let meta: any = null;
      if (metaStr) {
        try {
          meta = JSON.parse(metaStr.replace('__meta__:', ''));
        } catch {}
      }
      return {
        ...c,
        authorName: meta?.authorName || c.author?.fullName || 'User',
        authorRole: meta?.authorRole || (c.author?.employeeId === 'GI-EMP-000001' ? 'ADMIN' : 'EMPLOYEE'),
        isClientAuthor: Boolean(meta?.isClient || meta?.authorRole === 'CLIENT'),
        clientCompany: meta?.companyName,
      };
    });

    return NextResponse.json({
      ...task,
      comments: enrichedComments,
    });
  } catch (error: any) {
    console.error('Error fetching task details:', error);
    return NextResponse.json({ error: 'Failed to fetch task details' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const task = await prisma.task.findUnique({
      where: { id: params.id },
      include: {
        client: true,
        assignedTo: { select: { id: true, fullName: true, employeeId: true } },
      },
    });

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    // Permission check
    const isInternalAdmin = isAdminOrHR(user.role) || isManagerOrAbove(user.role);
    const isOwnerClient = user.role === 'CLIENT' && (
      task.clientId === user.clientId ||
      task.clientId === user.parentClientId ||
      task.client?.clientId === user.clientId ||
      task.client?.id === user.parentClientId ||
      task.client?.userId === user.id
    );
    const isAssignee =
      user.employeeProfile?.id === task.assignedToId ||
      user.employeeProfileId === task.assignedToId ||
      user.employeeId === task.assignedTo?.employeeId;

    if (!isInternalAdmin && !isOwnerClient) {
      return NextResponse.json({ error: 'Only task managers, admins, or the owning client may edit task details.' }, { status: 403 });
    }

    const body = await req.json();

    // Strictly allowlist mutable fields to prevent mass assignment (status, clientId, assignedToId, createdById blocked)
    const allowedData: Record<string, unknown> = {};
    if (typeof body.title === 'string' && body.title.trim()) allowedData.title = body.title.trim();
    if (typeof body.description === 'string') allowedData.description = body.description;
    if (typeof body.priority === 'string') allowedData.priority = body.priority;
    if (typeof body.category === 'string') allowedData.category = body.category;
    if (body.dueDate !== undefined) allowedData.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    if (body.estimatedHours !== undefined && !isNaN(Number(body.estimatedHours))) {
      allowedData.estimatedHours = Number(body.estimatedHours);
    }

    const updatedTask = await prisma.task.update({
      where: { id: params.id },
      data: allowedData,
    });

    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId || user.clientId || 'USER',
      action: 'UPDATE_TASK',
      entityType: 'TASK',
      entityId: task.id,
      newData: JSON.stringify(allowedData),
    });

    return NextResponse.json(updatedTask);
  } catch (error: any) {
    console.error('Error updating task:', error);
    return NextResponse.json({ error: 'Failed to update task' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const task = await prisma.task.findUnique({
      where: { id: params.id },
      include: { client: true },
    });

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const isInternalAdmin = isAdminOrHR(user.role) || isManagerOrAbove(user.role);
    const isOwnerClient = user.role === 'CLIENT' && (
      task.clientId === user.clientId ||
      task.clientId === user.parentClientId ||
      task.client?.clientId === user.clientId ||
      task.client?.id === user.parentClientId ||
      task.client?.userId === user.id
    );

    if (!isInternalAdmin && !isOwnerClient) {
      return NextResponse.json({ error: 'Permission denied to delete this task.' }, { status: 403 });
    }

    await prisma.task.delete({
      where: { id: params.id },
    });

    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId || user.clientId || 'USER',
      action: 'DELETE_TASK',
      entityType: 'TASK',
      entityId: task.id,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting task:', error);
    return NextResponse.json({ error: 'Failed to delete task' }, { status: 500 });
  }
}
