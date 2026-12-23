import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, AUTH_COOKIE_NAME, invalidateSessionUserCache, verifyToken } from '@/lib/auth';
import { logAuditEvent } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';
import { sanitizeError } from '@/lib/api-guard';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    const ip = getClientIp(req);
    const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;

    if (token) {
      const decoded = verifyToken(token);
      if (decoded?.jti) {
        try {
          const { prisma } = await import('@/lib/prisma');
          await prisma.activeUserSession.updateMany({
            where: { sessionToken: decoded.jti, isValid: true },
            data: { isValid: false },
          });
        } catch (e) {
          console.warn('Could not revoke ActiveUserSession token on logout:', e);
        }
      }
    }

    if (user) {
      try {
        const { prisma } = await import('@/lib/prisma');
        const activeSession = await prisma.workSession.findFirst({
          where: { userId: user.id, status: { in: ['ACTIVE', 'IDLE', 'ON_BREAK'] } },
          orderBy: { createdAt: 'desc' },
        });
        if (activeSession) {
          const { endWorkSession } = await import('@/lib/session-manager');
          await endWorkSession(activeSession.sessionId);
        }
      } catch (e) {
        console.warn('Could not cleanly close workSession on logout:', e);
      }

      await logAuditEvent({
        actorUserId: user.id,
        actorEmployeeId: user.employeeId,
        action: 'LOGOUT',
        entityType: 'AUTH',
        ipAddress: ip,
        status: 'SUCCESS',
      });
    }

    const response = NextResponse.json({ success: true, message: 'Logged out successfully' });
    invalidateSessionUserCache(token, user?.id);
    response.cookies.delete(AUTH_COOKIE_NAME);
    return response;
  } catch (error: any) {
    return sanitizeError(error, 'Logout failed');
  }
}
