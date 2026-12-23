import { NextRequest, NextResponse } from 'next/server';
import { prisma, isValidObjectId } from '@/lib/prisma';
import { revokeUserSessions, invalidateSessionUserCache } from '@/lib/auth';
import { getSessionUser } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { canAccessAdminTeam, isAdmin } from '@/lib/rbac';
import { sanitizeError } from '@/lib/api-guard';

interface RouteContext {
  params: { id: string };
}

async function isInvitationAuthorized(user: any, invitation: any): Promise<boolean> {
  if (isAdmin(user.role)) {
    return invitation.inviterRole === 'ADMIN' && canAccessAdminTeam(user);
  }
  if (invitation.inviterUserId === user.id && !user.isDelegated) return true;
  if (user.role === 'CLIENT') {
    if (user.isDelegated && !(user.delegatedPermissions || []).includes('shared-access')) {
      return false;
    }
    const clientRecord = await prisma.client.findFirst({
      where: {
        OR: [
          { userId: user.id },
          ...(user.clientId ? [{ clientId: user.clientId }] : []),
          ...(isValidObjectId(user.clientId) ? [{ id: user.clientId }] : []),
          ...(user.parentClientId ? [{ clientId: user.parentClientId }] : []),
          ...(isValidObjectId(user.parentClientId) ? [{ id: user.parentClientId }] : []),
        ],
      },
      select: { id: true },
    });
    if (clientRecord?.id && invitation.clientId === clientRecord.id) return true;
  }
  return false;
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const body = await req.json();
    const { action } = body; // 'REVOKE' | 'REACTIVATE'

    const invitation = await prisma.accountInvitation.findUnique({
      where: { id },
    });

    if (!invitation) {
      return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    }

    // Check authority: user must be admin or the client who invited
    if (!(await isInvitationAuthorized(user, invitation))) {
      return NextResponse.json({ error: 'Forbidden: You cannot modify this invitation' }, { status: 403 });
    }

    if (action === 'REVOKE') {
      const updated = await prisma.accountInvitation.update({
        where: { id },
        data: {
          status: 'REVOKED',
          revokedAt: new Date(),
          revokedBy: user.email,
        },
      });

      // Instantly suspend and deactivate the accepted user account
      if (invitation.acceptedUserId) {
        await prisma.user.update({
          where: { id: invitation.acceptedUserId },
          data: {
            isActive: false,
            isSuspended: true,
          },
        });
        await revokeUserSessions(invitation.acceptedUserId);
      }

      invalidateSessionUserCache();

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeId || 'ADMIN',
        action: 'DELEGATED_ACCOUNT_ACCESS_REVOKED',
        entityType: 'AUTH',
        entityId: id,
        reason: `Revoked access for invited person: ${invitation.email}`,
        ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
        userAgent: req.headers.get('user-agent') || 'Unknown',
        status: 'SUCCESS',
      });

      return NextResponse.json({ success: true, invitation: updated, message: 'Access has been revoked and disabled immediately.' });
    } else if (action === 'REACTIVATE') {
      const updated = await prisma.accountInvitation.update({
        where: { id },
        data: {
          status: 'ACTIVE',
          revokedAt: null,
          revokedBy: null,
        },
      });

      if (invitation.acceptedUserId) {
        await prisma.user.update({
          where: { id: invitation.acceptedUserId },
          data: {
            isActive: true,
            isSuspended: false,
          },
        });
      }

      invalidateSessionUserCache();

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeId || 'ADMIN',
        action: 'DELEGATED_ACCOUNT_ACCESS_REACTIVATED',
        entityType: 'AUTH',
        entityId: id,
        reason: `Reactivated access for invited person: ${invitation.email}`,
        ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
        userAgent: req.headers.get('user-agent') || 'Unknown',
        status: 'SUCCESS',
      });

      return NextResponse.json({ success: true, invitation: updated, message: 'Access has been restored successfully.' });
    }

    return NextResponse.json({ error: 'Invalid action specified' }, { status: 400 });
  } catch (error: any) {
    console.error('Update invitation status error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const body = await req.json();
    const { permissions, designation, name } = body;

    const invitation = await prisma.accountInvitation.findUnique({
      where: { id },
    });

    if (!invitation) {
      return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    }

    if (!(await isInvitationAuthorized(user, invitation))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const allowedClient = new Set(['overview', 'employees', 'onboarding', 'attendance', 'leave', 'tasks', 'documents', 'subscription', 'history', 'requests', 'shared-access', 'hrm-dashboard', 'hrm-lifecycle', 'hrm-recruitment', 'hrm-payroll', 'hrm-helpdesk', 'hrm-organization', 'canBlockEmployees', 'canDeleteEmployees']);
    const allowedAdmin = new Set(['cms_full', 'hrm_full', 'workforce_full', 'payroll_admin', 'compliance_admin', 'tasks_admin', 'security_audit', 'system_settings', 'admin-invites', 'password-requests', 'all_access']);
    const safePerms = Array.isArray(permissions)
      ? permissions.filter((p: any) => typeof p === 'string' && (invitation.inviterRole === 'CLIENT' ? allowedClient.has(p) : allowedAdmin.has(p)))
      : undefined;

    const updated = await prisma.accountInvitation.update({
      where: { id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(designation ? { designation: designation.trim() } : {}),
        ...(safePerms ? { permissions: JSON.stringify(safePerms) } : {}),
      },
    });

    if (invitation.acceptedUserId && safePerms) {
      await prisma.user.update({
        where: { id: invitation.acceptedUserId },
        data: {
          delegatedPermissions: JSON.stringify(safePerms),
        },
      });
    }

    invalidateSessionUserCache();

    return NextResponse.json({ success: true, invitation: updated });
  } catch (error: any) {
    return sanitizeError(error, 'Failed to update invitation');
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const invitation = await prisma.accountInvitation.findUnique({
      where: { id },
    });

    if (!invitation) {
      return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    }

    if (!(await isInvitationAuthorized(user, invitation))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // If accepted user exists, suspend their account
    if (invitation.acceptedUserId) {
      await prisma.user.update({
        where: { id: invitation.acceptedUserId },
        data: {
          isActive: false,
          isSuspended: true,
        },
      });
    }

    await prisma.accountInvitation.delete({
      where: { id },
    });

    invalidateSessionUserCache();

    return NextResponse.json({ success: true, message: 'Invitation deleted and access disabled.' });
  } catch (error: any) {
    console.error('Delete invitation error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
