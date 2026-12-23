import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logAuditEvent } from '@/lib/audit';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { sanitizeError } from '@/lib/api-guard';

const GENERIC_RESET_RESPONSE = {
  success: true,
  message: 'If an eligible account matches this identifier, your password reset request has been forwarded to your administrator.',
};

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`forgot:${ip}`, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many reset requests. Please try again in ${rate.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { identifier, reason } = body;

    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
      return NextResponse.json({ error: 'Please enter your registered Email, Phone Number, or Account ID.' }, { status: 400 });
    }

    const clean = identifier.trim();
    const cleanLower = clean.toLowerCase();
    const cleanUpper = clean.toUpperCase();

    let targetUser: any = null;
    let employeeRecord: any = null;
    let clientRecord: any = null;
    let roleType: 'EMPLOYEE' | 'CLIENT' = 'EMPLOYEE';

    // 1. Try finding employee
    employeeRecord = await prisma.employee.findFirst({
      where: {
        OR: [
          { employeeId: cleanUpper },
          { phone: clean },
          { phone: clean.replace(/\s+/g, '') },
          { personalEmail: cleanLower },
          { user: { email: cleanLower } },
        ],
      },
      include: {
        user: true,
        client: true,
      },
    });

    if (employeeRecord) {
      targetUser = employeeRecord.user;
      roleType = 'EMPLOYEE';
    }

    // 2. If not employee, try finding client
    if (!targetUser) {
      clientRecord = await prisma.client.findFirst({
        where: {
          OR: [
            { clientId: cleanUpper },
            { mobile: clean },
            { mobile: clean.replace(/\s+/g, '') },
            { email: cleanLower },
            { user: { email: cleanLower } },
          ],
        },
        include: {
          user: true,
        },
      });

      if (clientRecord) {
        targetUser = clientRecord.user;
        roleType = 'CLIENT';
      }
    }

    // 3. If still not found, check User by email
    if (!targetUser) {
      const user = await prisma.user.findUnique({
        where: { email: cleanLower },
        include: {
          role: true,
          employeeProfile: { include: { client: true } },
          clientProfile: true,
        },
      });

      if (user) {
        targetUser = user;
        if (user.employeeProfile) {
          employeeRecord = user.employeeProfile;
          roleType = 'EMPLOYEE';
        } else if (user.clientProfile || user.role?.name === 'CLIENT') {
          clientRecord = user.clientProfile;
          roleType = 'CLIENT';
        } else {
          // Admin account
          roleType = 'CLIENT';
        }
      }
    }

    if (!targetUser) {
      return NextResponse.json(GENERIC_RESET_RESPONSE, { status: 200 });
    }

    // Determine target recipient for the reset request
    let targetRole: 'ADMIN' | 'CLIENT' | 'BOTH' = 'ADMIN';
    let targetClientId: string | undefined = undefined;
    let targetName = 'Growth India HQ Admin';

    if (roleType === 'CLIENT') {
      // Client password reset request -> goes to Admin
      targetRole = 'ADMIN';
      targetName = 'Growth India System Administrator';
    } else {
      // Employee password reset request -> goes to BOTH Client employer and Admin!
      if (employeeRecord?.clientId && employeeRecord?.client) {
        targetRole = 'BOTH';
        targetClientId = employeeRecord.clientId;
        targetName = `${employeeRecord.client.companyName} & Growth India Admin`;
      } else {
        targetRole = 'ADMIN';
        targetName = 'Growth India System Administrator';
      }
    }

    // Fetch existing requests from SystemSetting
    const setting = await prisma.systemSetting.findUnique({
      where: { key: 'PASSWORD_RESET_REQUESTS' },
    });

    let requests: any[] = [];
    if (setting?.value) {
      try {
        requests = JSON.parse(setting.value);
      } catch (e) {
        requests = [];
      }
    }

    // Check if a pending request already exists in the last 2 hours
    const existingPending = requests.find(
      (r: any) =>
        r.userId === targetUser.id &&
        r.status === 'PENDING' &&
        Date.now() - new Date(r.createdAt).getTime() < 2 * 60 * 60 * 1000
    );

    if (existingPending) {
      return NextResponse.json({
        ...GENERIC_RESET_RESPONSE,
        alreadyRequested: true,
      });
    }

    const newRequest = {
      id: `PRR-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`,
      userId: targetUser.id,
      requesterId: employeeRecord?.employeeId || clientRecord?.clientId || targetUser.email,
      requesterName: employeeRecord?.fullName || clientRecord?.companyName || clientRecord?.contactPerson || targetUser.email,
      requesterRole: roleType,
      email: targetUser.email,
      phone: employeeRecord?.phone || clientRecord?.mobile || 'N/A',
      companyName: employeeRecord?.client?.companyName || clientRecord?.companyName || 'Growth India Staff',
      targetRole,
      targetClientId,
      targetName,
      reason: reason?.trim() || 'User requested password reset from login portal',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    requests.unshift(newRequest);
    // Keep last 100 requests
    if (requests.length > 100) requests = requests.slice(0, 100);

    await prisma.systemSetting.upsert({
      where: { key: 'PASSWORD_RESET_REQUESTS' },
      update: {
        value: JSON.stringify(requests),
        updatedAt: new Date(),
      },
      create: {
        key: 'PASSWORD_RESET_REQUESTS',
        value: JSON.stringify(requests),
        category: 'SECURITY',
        description: 'Store queue of pending and resolved password reset requests',
      },
    });

    await logAuditEvent({
      actorUserId: targetUser.id,
      actorEmployeeId: employeeRecord?.employeeId || clientRecord?.clientId || 'USER',
      action: 'REQUEST_PASSWORD_RESET',
      entityType: 'AUTH',
      entityId: newRequest.id,
      newData: { requestId: newRequest.id, targetRole },
      ipAddress: ip,
      status: 'SUCCESS',
    });

    return NextResponse.json({
      ...GENERIC_RESET_RESPONSE,
      requestId: newRequest.id,
    });
  } catch (error: any) {
    return sanitizeError(error, 'Unable to submit password reset request.');
  }
}
