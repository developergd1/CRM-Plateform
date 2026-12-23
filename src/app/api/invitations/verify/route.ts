import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const INVITATION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`invite-verify:${ip}`, 30, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ valid: false, error: 'Too many verification attempts.' }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.json({ valid: false, error: 'Token is required' }, { status: 400 });
    }

    const invitation = await prisma.accountInvitation.findUnique({
      where: { token },
    });

    if (!invitation) {
      return NextResponse.json(
        { valid: false, error: 'This invitation link does not exist or has expired.' },
        { status: 404 }
      );
    }

    if (invitation.status === 'ACCEPTED') {
      return NextResponse.json(
        {
          valid: false,
          isAccepted: true,
          error: 'This invitation has already been accepted. Tokens are single-use only.',
        },
        { status: 410 }
      );
    }

    if (invitation.status === 'REVOKED') {
      return NextResponse.json(
        {
          valid: false,
          isRevoked: true,
          error: 'Access Denied: This invitation link has been deactivated/revoked by the account administrator.',
        },
        { status: 403 }
      );
    }

    if (Date.now() - new Date(invitation.updatedAt).getTime() > INVITATION_MAX_AGE_MS) {
      return NextResponse.json(
        {
          valid: false,
          error: 'This invitation link has expired. Please request a fresh invitation.',
        },
        { status: 410 }
      );
    }

    let inviterName = 'Platform Administrator';
    let organizationName = 'Growth India Enterprise Headquarters';

    if (invitation.inviterRole === 'CLIENT') {
      let client = null;
      if (invitation.clientId) {
        client = await prisma.client.findUnique({ where: { id: invitation.clientId } });
      }
      if (!client) {
        client = await prisma.client.findFirst({ where: { userId: invitation.inviterUserId } });
      }

      if (client) {
        inviterName = client.contactPerson || client.companyName;
        organizationName = client.companyName;
      } else {
        inviterName = 'Corporate Client';
        organizationName = 'Corporate Client Organization';
      }
    } else {
      const inviterUser = await prisma.user.findUnique({
        where: { id: invitation.inviterUserId },
        include: { employeeProfile: true },
      });
      if (inviterUser?.employeeProfile?.fullName) {
        inviterName = inviterUser.employeeProfile.fullName;
      }
    }

    let parsedPermissions: string[] = [];
    try {
      parsedPermissions = JSON.parse(invitation.permissions);
    } catch (e) {
      parsedPermissions = [];
    }

    return NextResponse.json({
      valid: true,
      invitation: {
        id: invitation.id,
        name: invitation.name,
        email: invitation.email,
        designation: invitation.designation,
        inviterRole: invitation.inviterRole,
        inviterName,
        organizationName,
        permissions: parsedPermissions,
        isAlreadyAccepted: !!invitation.acceptedAt,
      },
    });
  } catch (error: any) {
    console.error('Verify invitation error:', error);
    return NextResponse.json({ valid: false, error: error.message || 'Internal server error' }, { status: 500 });
  }
}
