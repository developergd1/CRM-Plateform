import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { getEmployeeActiveSession, recordActivityEvent } from '@/lib/session-manager';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [
          { userId: user.id },
          ...(user.employeeId ? [{ employeeId: user.employeeId }] : []),
        ],
      },
    });
    if (!employee) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

    const today = new Date().toISOString().split('T')[0];

    const attendance = await prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
      include: { breaks: true },
    });

    if (!attendance) {
      return NextResponse.json({ error: 'No attendance record found for today.' }, { status: 400 });
    }

    const openBreak = attendance.breaks.find((b) => !b.breakEndTime);
    if (!openBreak) {
      return NextResponse.json({ error: 'No active break to end.' }, { status: 400 });
    }

    const now = new Date();
    const duration = Math.max(1, Math.round((now.getTime() - new Date(openBreak.breakStartTime).getTime()) / 60000));

    // Compute totalBreakMinutes in memory without extra DB round-trip
    const totalBreakMinutes = attendance.breaks.reduce(
      (acc, curr) => acc + (curr.id === openBreak.id ? duration : (curr.durationMinutes || 0)),
      0
    );

    const [updatedBreak] = await Promise.all([
      prisma.attendanceBreak.update({
        where: { id: openBreak.id },
        data: {
          breakEndTime: now,
          durationMinutes: duration,
        },
      }),
      prisma.attendance.update({
        where: { id: attendance.id },
        data: { totalBreakMinutes },
      }),
    ]);

    // Non-blocking activity log in active session
    void getEmployeeActiveSession(employee.id).then((activeSession) => {
      if (activeSession) {
        return recordActivityEvent({
          sessionId: activeSession.sessionId,
          employeeId: employee.id,
          eventType: 'BREAK_END',
          description: `Break ended (${openBreak.breakType}) after ${duration} minutes`,
          metadata: { breakType: openBreak.breakType, durationMinutes: duration },
        });
      }
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `${openBreak.breakType} break ended (${duration} mins)`,
      break: updatedBreak,
      totalBreakMinutes,
    });
  } catch (error: any) {
    console.error('Break end error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
