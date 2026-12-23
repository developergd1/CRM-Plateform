import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { createToken, AUTH_COOKIE_NAME, invalidateSessionUserCache } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isStrongPassword, sanitizeError } from '@/lib/api-guard';

const INVITATION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`invite-accept:${ip}`, 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Please wait ${rate.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { token, password, confirmPassword } = body;

    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Invitation token is required' }, { status: 400 });
    }

    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: 'Password must be between 8 and 128 characters' }, { status: 400 });
    }

    if (password !== confirmPassword) {
      return NextResponse.json({ error: 'Passwords do not match' }, { status: 400 });
    }

    const invitation = await prisma.accountInvitation.findUnique({
      where: { token },
    });

    if (!invitation) {
      return NextResponse.json({ error: 'Invitation link does not exist or is invalid.' }, { status: 404 });
    }

    if (invitation.status === 'ACCEPTED') {
      return NextResponse.json(
        { error: 'This invitation has already been accepted. Tokens are single-use only.' },
        { status: 410 }
      );
    }

    if (invitation.status === 'REVOKED') {
      return NextResponse.json(
        { error: 'Access Denied: This invitation has been deactivated/revoked by the administrator.' },
        { status: 403 }
      );
    }

    // Enforce 7-day invitation expiration
    if (Date.now() - new Date(invitation.updatedAt).getTime() > INVITATION_MAX_AGE_MS) {
      return NextResponse.json(
        { error: 'This invitation link has expired. Please request a fresh invitation link.' },
        { status: 410 }
      );
    }

    const cleanEmail = invitation.email.toLowerCase().trim();

    // CRITICAL SECURITY RULE: Never overwrite or hijack an existing user account via invitation acceptance!
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        {
          error: 'An account with this email address already exists. Invitation links cannot overwrite existing accounts.',
        },
        { status: 409 }
      );
    }

    // Atomic single-use claim before creating user
    const claimResult = await prisma.accountInvitation.updateMany({
      where: {
        id: invitation.id,
        status: 'ACTIVE',
      },
      data: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    if (claimResult.count === 0) {
      return NextResponse.json(
        { error: 'This invitation has already been claimed or revoked.' },
        { status: 410 }
      );
    }

    const targetRoleName = invitation.inviterRole === 'ADMIN' ? 'ADMIN' : 'CLIENT';
    const roleRecord = await prisma.role.findFirst({
      where: { name: targetRoleName },
    });

    if (!roleRecord) {
      await prisma.accountInvitation.update({
        where: { id: invitation.id },
        data: { status: 'ACTIVE', acceptedAt: null },
      });
      return NextResponse.json({ error: `System role ${targetRoleName} not initialized.` }, { status: 500 });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        email: cleanEmail,
        passwordHash,
        roleId: roleRecord.id,
        isActive: true,
        isSuspended: false,
        isDelegated: true,
        parentUserId: invitation.inviterUserId,
        parentClientId: invitation.clientId || null,
        delegatedPermissions: invitation.permissions,
        invitationId: invitation.id,
        lastLoginAt: new Date(),
      },
      include: { role: true },
    });

    let delegatedEmpCode = 'SHARED-USER';
    if (invitation.inviterRole === 'ADMIN') {
      const empCode = `GI-DLG-${user.id.slice(-6).toUpperCase()}`;
      delegatedEmpCode = empCode;
      await prisma.employee.create({
        data: {
          employeeId: empCode,
          userId: user.id,
          fullName: invitation.name,
          phone: `+91 9${Math.floor(100000000 + Math.random() * 899999999)}`,
          personalEmail: cleanEmail,
          designation: invitation.designation || 'Delegated Admin Associate',
          departmentName: 'Shared Administration',
          jobLocation: 'Headquarters',
          status: 'ACTIVE',
          createdBy: 'INVITATION_FLOW',
        },
      });
    } else {
      delegatedEmpCode = invitation.clientId || 'CLIENT-DELEGATED';
    }

    await prisma.accountInvitation.update({
      where: { id: invitation.id },
      data: { acceptedUserId: user.id },
    });

    invalidateSessionUserCache();

    const sessionJti = crypto.randomUUID();
    await prisma.activeUserSession.create({
      data: {
        userId: user.id,
        sessionToken: sessionJti,
        ipAddress: ip,
        userAgent: req.headers.get('user-agent') || 'Unknown',
        isValid: true,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    }).catch(() => {});

    const jwtToken = createToken({
      userId: user.id,
      email: user.email,
      role: roleRecord.name,
      employeeId: delegatedEmpCode,
      jti: sessionJti,
    });

    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.email,
      action: 'DELEGATED_ACCOUNT_INVITATION_ACCEPTED',
      entityType: 'AUTH',
      entityId: invitation.id,
      reason: `Account activated for invited user`,
      ipAddress: ip,
      userAgent: req.headers.get('user-agent') || 'Unknown',
      status: 'SUCCESS',
    });

    const redirectTo = invitation.inviterRole === 'ADMIN' ? '/growthIndia' : '/client';

    const response = NextResponse.json({
      success: true,
      redirectTo,
      message: 'Account activated successfully! Redirecting to workspace...',
      user: {
        id: user.id,
        email: user.email,
        fullName: invitation.name,
        role: roleRecord.name,
        isDelegated: true,
      },
    });

    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: jwtToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (error: any) {
    return sanitizeError(error, 'Failed to accept invitation');
  }
}
