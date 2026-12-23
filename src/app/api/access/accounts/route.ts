import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma, getEmployeeLookup, resolveClientObjectId } from '@/lib/prisma';
import { revokeUserSessions } from '@/lib/auth';
import { isAdminOrHR, isAdmin } from '@/lib/rbac';
import { logAuditEvent } from '@/lib/audit';
import { requireSession, requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getClientIp } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req);
    if (auth.error) return auth.error;
    const user = auth.user;

    const roleErr = requireClientOrAdmin(user);
    if (roleErr) return roleErr;

    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search')?.toLowerCase().trim() || '';

    let clientObjId: string | null = null;
    if (user.role === 'CLIENT') {
      clientObjId = await resolveClientObjectId(user.parentClientId || user.clientId || user.id);
      if (!clientObjId) {
        return NextResponse.json({ error: 'Forbidden: Client organization not resolved' }, { status: 403 });
      }
    }

    const users = await prisma.user.findMany({
      where: {
        role: { name: { notIn: ['ADMIN', 'SUPER_ADMIN'] } },
        ...(clientObjId
          ? {
              employeeProfile: {
                is: { clientId: clientObjId },
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { email: { contains: search } },
                { employeeProfile: { fullName: { contains: search } } },
                { employeeProfile: { employeeId: { contains: search } } },
                { employeeProfile: { client: { companyName: { contains: search } } } },
              ],
            }
          : {}),
      },
      include: {
        role: true,
        employeeProfile: {
          select: {
            id: true,
            employeeId: true,
            fullName: true,
            designation: true,
            departmentName: true,
            status: true,
            isBlocked: true,
            phone: true,
            clientId: true,
            client: { select: { companyName: true, clientId: true } },
          },
        },
        sessions: {
          where: { isValid: true },
          orderBy: { lastActiveAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const accounts = users.map((u) => ({
      userId: u.id,
      email: u.email,
      role: u.role.displayName || u.role.name,
      isActive: u.isActive,
      isSuspended: u.isSuspended,
      accountStatus: u.isSuspended ? 'SUSPENDED' : !u.isActive ? 'DEACTIVATED' : u.employeeProfile?.isBlocked ? 'BLOCKED' : 'ACTIVE',
      lastLoginAt: u.lastLoginAt,
      mfaEnabled: u.mfaEnabled,
      isDelegated: u.isDelegated,
      employee: u.employeeProfile,
      activeSessionsCount: u.sessions.length,
      recentSessions: u.sessions.map((s) => ({
        id: s.id,
        deviceType: s.deviceType || 'Web Browser',
        ipAddress: s.ipAddress || '127.0.0.1',
        lastActiveAt: s.lastActiveAt,
        createdAt: s.createdAt,
      })),
    }));

    const resetRequestsSetting = await prisma.systemSetting.findUnique({ where: { key: 'PASSWORD_RESET_REQUESTS' } });
    let pendingResetRequests = resetRequestsSetting?.value
      ? JSON.parse(resetRequestsSetting.value).filter((r: any) => r.status === 'PENDING')
      : [];

    if (clientObjId) {
      pendingResetRequests = pendingResetRequests.filter(
        (r: any) => (r.targetRole === 'CLIENT' || r.targetRole === 'BOTH') && r.targetClientId === clientObjId
      );
    }

    return NextResponse.json({
      success: true,
      accounts,
      pendingResetRequests,
    });
  } catch (err: any) {
    return sanitizeError(err, 'Failed to fetch managed accounts');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSession(req);
    if (auth.error) return auth.error;
    const user = auth.user;

    const roleErr = requireClientOrAdmin(user);
    if (roleErr) return roleErr;

    const body = await req.json().catch(() => ({}));
    const { action, userId, employeeId, reason = 'Administrative security maintenance' } = body;

    let targetUserId = userId;
    if (!targetUserId && employeeId) {
      const emp = await prisma.employee.findFirst({ where: getEmployeeLookup(employeeId), select: { userId: true } });
      targetUserId = emp?.userId;
    }

    if (!targetUserId || typeof targetUserId !== 'string') {
      return NextResponse.json({ error: 'Target user ID or employee ID is required.' }, { status: 400 });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: { role: true, employeeProfile: true, clientProfile: true },
    });
    if (!targetUser) return NextResponse.json({ error: 'User account not found.' }, { status: 404 });

    // Never allow managing SUPER_ADMIN / ADMIN accounts from this endpoint (unless SUPER_ADMIN acting on non-self)
    if (isAdmin(targetUser.role.name)) {
      if (user.role !== 'SUPER_ADMIN' || targetUser.role.name === 'SUPER_ADMIN') {
        return NextResponse.json(
          { error: 'Forbidden: Privileged administrator accounts cannot be modified via access manager.' },
          { status: 403 }
        );
      }
    }

    // Strict Client tenant isolation: CLIENT can only manage employees inside their own client org
    if (user.role === 'CLIENT') {
      const callerClientId = await resolveClientObjectId(user.parentClientId || user.clientId || user.id);
      if (
        !callerClientId ||
        targetUser.role.name !== 'EMPLOYEE' ||
        targetUser.employeeProfile?.clientId !== callerClientId
      ) {
        return NextResponse.json(
          { error: 'Forbidden: Cross-tenant or unauthorized account modification denied.' },
          { status: 403 }
        );
      }
    }

    // Prevent self-lockout / self-suspension
    if (targetUser.id === user.id) {
      return NextResponse.json({ error: 'Forbidden: You cannot modify your own session or suspension state here.' }, { status: 400 });
    }

    const ip = getClientIp(req);

    if (action === 'REVOKE_SESSIONS' || action === 'FORCE_LOGOUT') {
      await revokeUserSessions(targetUserId);

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeId || 'ADMIN',
        action: 'REVOKE_ALL_SESSIONS',
        entityType: 'AUTH',
        entityId: targetUserId,
        reason,
        ipAddress: ip,
        status: 'SUCCESS',
      });

      return NextResponse.json({
        success: true,
        message: `All active sessions revoked for ${targetUser.email}. Immediate re-login required.`,
      });
    }

    if (action === 'INITIATE_PASSWORD_RESET') {
      if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      // Cryptographically strong one-time temporary password (16 chars random entropy)
      const randomSecret = crypto.randomBytes(12).toString('base64url');
      const tempPass = `GI#${randomSecret}`;
      const passwordHash = await bcrypt.hash(tempPass, 12);

      await prisma.user.update({
        where: { id: targetUserId },
        data: {
          passwordHash,
          failedAttempts: 0,
          lockoutUntil: null,
          isSuspended: false,
        },
      });

      await revokeUserSessions(targetUserId);

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeId || 'ADMIN',
        action: 'RESET_PASSWORD_TOKEN',
        entityType: 'AUTH',
        entityId: targetUserId,
        reason,
        ipAddress: ip,
        status: 'SUCCESS',
      });

      return NextResponse.json({
        success: true,
        message: `Password reset completed for ${targetUser.email}. All previous sessions invalidated.`,
        tempCredentials: {
          email: targetUser.email,
          temporaryPassword: tempPass,
          notice: 'Share securely via verified channel; user should rotate immediately.',
        },
      });
    }

    if (action === 'TOGGLE_SUSPEND') {
      const willSuspend = !targetUser.isSuspended;
      await prisma.user.update({
        where: { id: targetUserId },
        data: { isSuspended: willSuspend, isActive: !willSuspend },
      });

      if (targetUser.employeeProfile?.id) {
        await prisma.employee.update({
          where: { id: targetUser.employeeProfile.id },
          data: { status: willSuspend ? 'BLOCKED' : 'ACTIVE', isBlocked: willSuspend },
        });
      }

      if (willSuspend) {
        await revokeUserSessions(targetUserId);
      }

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeId || 'ADMIN',
        action: willSuspend ? 'SUSPEND_ACCOUNT' : 'REACTIVATE_ACCOUNT',
        entityType: 'AUTH',
        entityId: targetUserId,
        reason,
        ipAddress: ip,
        status: 'SUCCESS',
      });

      return NextResponse.json({
        success: true,
        message: `Account ${willSuspend ? 'suspended' : 'reactivated'} successfully.`,
      });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    return sanitizeError(err, 'Failed to manage account access');
  }
}
