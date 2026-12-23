import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma, isValidObjectId, withDbRetry } from '@/lib/prisma';
import { createToken, AUTH_COOKIE_NAME } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { sanitizeError } from '@/lib/api-guard';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email, password, portalType } = body;

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return NextResponse.json({ error: 'Email/ID and password are required' }, { status: 400 });
    }

    const ip = getClientIp(req);
    const userAgent = req.headers.get('user-agent') || 'Unknown';
    const lookup = email.trim();
    const lookupLower = lookup.toLowerCase();
    const lookupUpper = lookup.toUpperCase();

    const rate = checkRateLimit(`login:${ip}:${lookupLower}`, 15, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Please retry in ${rate.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    // 1. Look up by direct user email
    let user = await withDbRetry(() =>
      prisma.user.findFirst({
        where: {
          OR: [
            { email: lookupLower },
            { email: lookup },
          ],
        },
        include: {
          role: true,
          employeeProfile: {
            include: {
              department: true,
              team: true,
              client: true,
            },
          },
        },
      })
    );


    // 2. If not found by email, look up by Employee ID or Phone Number
    if (!user) {
      const emp = await prisma.employee.findFirst({
        where: {
          OR: [
            { employeeId: lookup },
            { employeeId: lookupLower },
            { employeeId: lookupUpper },
            { phone: lookup },
            { phone: lookup.replace(/\s+/g, '') },
            { phone: lookup.startsWith('+91') ? lookup.replace('+91', '').trim() : `+91 ${lookup}` },
          ],
        },
        include: {
          user: { include: { role: true } },
          department: true,
          team: true,
          client: true,
        },
      });

      if (emp?.user) {
        user = {
          ...emp.user,
          employeeProfile: emp,
        } as any;
      }
    }

    // 3. If not found, look up by Client ID, Client Email, or Client Mobile Number
    if (!user) {
      const client = await prisma.client.findFirst({
        where: {
          OR: [
            { clientId: lookup },
            { clientId: lookupLower },
            { clientId: lookupUpper },
            { email: lookupLower },
            { email: lookup },
            { mobile: lookup },
            { mobile: lookup.replace(/\s+/g, '') },
            { mobile: lookup.startsWith('+91') ? lookup.replace('+91', '').trim() : `+91 ${lookup}` },
          ],
        },
        include: {
          user: { include: { role: true } },
        },
      });

      if (client?.user) {
        user = {
          ...client.user,
          employeeProfile: null,
        } as any;
      }
    }

    if (!user) {
      await logAuditEvent({
        action: 'FAILED_LOGIN_UNKNOWN_USER',
        entityType: 'AUTH',
        reason: 'Login attempt with non-existent user identifier',
        ipAddress: ip,
        userAgent,
        status: 'FAILED',
      });
      return NextResponse.json({ error: 'Invalid email/ID or password' }, { status: 401 });
    }

    // Check account temporary lockout BEFORE password comparison
    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      const retryAfter = Math.max(1, Math.ceil((user.lockoutUntil.getTime() - Date.now()) / 1000));
      return NextResponse.json(
        { error: `Account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(retryAfter / 60)} minute(s).` },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }

    // Verify password BEFORE revealing blocked/inactive status to prevent pre-auth enumeration
    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      const nextAttempts = (user.failedAttempts || 0) + 1;
      const shouldLock = nextAttempts >= 5;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedAttempts: nextAttempts,
          lockoutUntil: shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      }).catch(() => {});

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeProfile?.employeeId,
        action: shouldLock ? 'ACCOUNT_LOCKED_FAILED_ATTEMPTS' : 'FAILED_LOGIN_BAD_PASSWORD',
        entityType: 'AUTH',
        reason: shouldLock ? 'Account locked after 5 failed password attempts' : 'Incorrect password entered',
        ipAddress: ip,
        userAgent,
        status: 'FAILED',
      });
      return NextResponse.json({ error: 'Invalid email/ID or password' }, { status: 401 });
    }

    // Check if account, employee, or client organization is blocked/suspended/inactive
    let isClientInactive = false;
    let clientRecord: any = null;
    if (user.role.name === 'CLIENT') {
      clientRecord = await withDbRetry(() =>
        prisma.client.findFirst({
          where: {
            OR: [
              { userId: user.id },
              ...(user.parentClientId ? [{ clientId: user.parentClientId }] : []),
              ...(isValidObjectId(user.parentClientId) ? [{ id: user.parentClientId }] : []),
            ],
          },
        })
      );
      if (clientRecord && clientRecord.status === 'INACTIVE') {
        isClientInactive = true;
      }
    }

    const isBlocked =
      user.isSuspended ||
      !user.isActive ||
      isClientInactive ||
      user.employeeProfile?.status === 'BLOCKED' ||
      user.employeeProfile?.isBlocked ||
      user.employeeProfile?.status === 'SUSPENDED';

    if (isBlocked) {
      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeProfile?.employeeId || 'BLOCKED_USER',
        action: 'BLOCKED_LOGIN_SUSPENDED_ACCOUNT',
        entityType: 'AUTH',
        reason: isClientInactive
          ? 'Attempted login to inactive client organization'
          : 'Attempted login to blocked / suspended account without admin approval',
        ipAddress: ip,
        userAgent,
        status: 'DENIED',
      });
      return NextResponse.json(
        {
          error: isClientInactive
            ? 'Account Inactive: Your client organization has been deactivated. Please contact the Growth India Administration.'
            : 'Account Blocked: This account has been blocked by the Administrator. Access is strictly forbidden without authorized Admin approval.',
          isBlocked: true,
        },
        { status: 403 }
      );
    }

    const isAdminUser =
      user.role.name === 'ADMIN' ||
      user.role.name === 'SUPER_ADMIN' ||
      user.role.name === 'ADMIN_HR';

    // Strict Security Isolation:
    // 1. Prevent Admin login from the public Client/Employee Portal (http://localhost:3000/)
    if (portalType !== 'ADMIN' && isAdminUser) {
      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeProfile?.employeeId || 'ADMIN',
        action: 'ADMIN_LOGIN_BLOCKED_ON_PUBLIC_PORTAL',
        entityType: 'AUTH',
        reason: 'Administrator attempted authentication on standard public portal instead of secure /growthIndia gateway',
        ipAddress: ip,
        userAgent,
        status: 'DENIED',
      });
      return NextResponse.json(
        {
          error: 'Security Policy: Administrator accounts cannot log in through the public portal. Access denied.',
        },
        { status: 403 }
      );
    }

    // 2. Prevent Client / Employee login from the Admin Gateway (/growthIndia)
    if (portalType === 'ADMIN' && !isAdminUser) {
      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeProfile?.employeeId || user.email,
        action: 'NON_ADMIN_LOGIN_BLOCKED_ON_ADMIN_GATEWAY',
        entityType: 'AUTH',
        reason: 'Client or employee attempted authentication on secure /growthIndia gateway without administrator credentials',
        ipAddress: ip,
        userAgent,
        status: 'DENIED',
      });
      return NextResponse.json(
        {
          error: 'Access Denied: This console is strictly restricted to Platform Administrators. Clients and Employees must log in at the main portal.',
          isNonAdmin: true,
        },
        { status: 403 }
      );
    }


    // Generate JWT session with revocable jti
    const sessionJti = crypto.randomUUID();
    const token = createToken({
      userId: user.id,
      email: user.email,
      role: user.role.name,
      employeeId: user.employeeProfile?.employeeId || 'GI-EMP-000001',
      jti: sessionJti,
    });

    const activeUserSessionTask = withDbRetry(() =>
      prisma.activeUserSession.create({
        data: {
          userId: user.id,
          sessionToken: sessionJti,
          ipAddress: ip,
          userAgent,
          isValid: true,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      })
    ).catch(() => {});

    // Create or resume WorkSession ONLY for regular employees (never for ADMIN / CLIENT / Administration)
    const sessionTask =
      user.role.name === 'EMPLOYEE' &&
      user.employeeProfile &&
      user.employeeProfile.employeeId !== 'GI-EMP-000001'
        ? import('@/lib/session-manager').then(({ getOrCreateActiveSession }) =>
            getOrCreateActiveSession(user.id, user.employeeProfile!.id, ip, userAgent)
          )
        : Promise.resolve(null);

    await Promise.allSettled([
      activeUserSessionTask,
      sessionTask,
      withDbRetry(() =>
        prisma.user.update({
          where: { id: user.id },
          data: {
            lastLoginAt: new Date(),
            failedAttempts: 0,
            lockoutUntil: null,
          },
        })
      ).catch((err) => {
        console.warn('Non-fatal warning: Failed to update lastLoginAt during login:', err?.message || err);
      }),
      withDbRetry(() =>
        logAuditEvent({
          actorUserId: user.id,
          actorEmployeeId: user.employeeProfile?.employeeId || 'ADMIN',
          action: 'USER_LOGIN_SUCCESS',
          entityType: 'AUTH',
          reason: 'User authenticated successfully',
          ipAddress: ip,
          userAgent,
          status: 'SUCCESS',
        })
      ),
      ...(user.role.name === 'EMPLOYEE' && user.employeeProfile?.clientId
        ? [
            import('@/lib/notifications').then(({ notifyEmployeeLogin }) =>
              notifyEmployeeLogin({
                clientId: user.employeeProfile!.clientId,
                employeeName: user.employeeProfile!.fullName || user.email,
                employeeCode: user.employeeProfile!.employeeId || 'EMP',
                timeLabel: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
              })
            ),
          ]
        : []),
    ]);

    // Parse delegated permissions if present
    let delegatedPerms: string[] = [];
    if (user.delegatedPermissions) {
      try {
        delegatedPerms = JSON.parse(user.delegatedPermissions);
      } catch (e) {
        delegatedPerms = [];
      }
    }

    let returnUser: any = {
      id: user.id,
      email: user.email,
      role: user.role.name,
      roleDisplayName: user.isDelegated ? 'Delegated Administrator' : user.role.displayName,
      isDelegated: Boolean(user.isDelegated),
      delegatedPermissions: delegatedPerms,
    };

    if (user.role.name === 'CLIENT' && clientRecord) {
      returnUser = {
        ...returnUser,
        clientId: clientRecord.clientId,
        companyName: clientRecord.companyName,
        canBlockEmployees: clientRecord.canBlockEmployees,
        canDeleteEmployees: clientRecord.canDeleteEmployees,
        fullName: clientRecord.contactPerson || clientRecord.companyName,
        designation: 'Client Administrator',
        department: clientRecord.industry || 'Corporate Client',
        assignedModules: (clientRecord as any).assignedModules || ['CMS'],
      };
    } else if (user.employeeProfile) {
      returnUser = {
        ...returnUser,
        employeeId: user.employeeProfile.employeeId,
        clientId: user.employeeProfile.clientId,
        companyName: user.employeeProfile.client?.companyName,
        fullName: user.employeeProfile.fullName,
        designation: user.employeeProfile.designation,
        department: user.employeeProfile.departmentName || user.employeeProfile.department?.name || 'General Operations',
      };
    } else {
      returnUser = {
        ...returnUser,
        employeeId: 'GI-EMP-000001',
        fullName: 'Administrator',
        designation: 'Platform Head',
        department: 'General Operations',
      };
    }

    const response = NextResponse.json({
      success: true,
      user: returnUser,
    });

    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (error: any) {
    return sanitizeError(error, 'Authentication failed due to a server error.');
  }
}
