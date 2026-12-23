import { NextRequest, NextResponse } from 'next/server';
import { prisma, isValidObjectId } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { hrmStore, HrmAttendance } from '@/lib/hrmStore';
import { syncAutoAbsentAttendance } from '@/services/hrm/attendance-sync.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { getTenantContext, checkModuleAccess } = await import('@/lib/tenant');
    const moduleForbidden = checkModuleAccess(user, 'HRM');
    if (moduleForbidden) return moduleForbidden;

    const tenantContext = await getTenantContext(req);
    const { resolveClientObjectId } = await import('@/lib/prisma');
    const { searchParams } = new URL(req.url);
    const tenantParam = searchParams.get('tenantId');
    const dateParam = searchParams.get('date');
    const monthParam = searchParams.get('month'); // YYYY-MM
    let clientDocId = tenantContext?.clientDocId || null;
    if (!clientDocId && tenantParam && tenantParam !== 'ten-growth-india' && !tenantParam.startsWith('ten-')) {
      clientDocId = await resolveClientObjectId(tenantParam);
    }

    const [yStr, mStr] = (monthParam || '').split('-');
    await syncAutoAbsentAttendance({
      clientId: clientDocId,
      ...(yStr && mStr ? { year: Number(yStr), month: Number(mStr) } : {}),
    });

    const where: any = {
      ...(clientDocId ? { employee: { clientId: clientDocId } } : (tenantContext?.isAdmin ? {} : { employee: { clientId: null } })),
      ...(dateParam ? { date: dateParam } : {}),
      ...(monthParam ? { date: { startsWith: monthParam } } : {}),
    };

    const dbAttendance = await prisma.attendance.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true, departmentName: true } },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });

    if (dbAttendance.length > 0) {
      const mappedAttendance: HrmAttendance[] = dbAttendance.map((a) => ({
        id: a.id,
        tenantId: clientDocId || 'ten-growth-india',
        employeeId: a.employee.employeeId,
        employeeName: a.employee.fullName,
        date: a.date,
        checkIn: a.checkInTime ? new Date(a.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A',
        checkOut: a.checkOutTime ? new Date(a.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
        totalHours: Math.round((a.totalWorkMinutes / 60) * 10) / 10,
        breakMinutes: a.totalBreakMinutes,
        status: a.status as any,
        overtimeMinutes: a.overtimeMinutes,
      }));

      const stats = {
        totalPresent: mappedAttendance.filter((a) => a.status === 'PRESENT').length,
        totalLate: mappedAttendance.filter((a) => a.status === 'LATE').length,
        totalOnLeave: mappedAttendance.filter((a) => a.status === 'ON_LEAVE' || a.status === 'HALF_DAY').length,
        totalAbsent: mappedAttendance.filter((a) => a.status === 'ABSENT').length,
        avgWorkingHours: 8.5,
      };

      return NextResponse.json({
        success: true,
        attendance: mappedAttendance,
        stats,
      });
    }

    // Return authentic empty state when no database attendance records match
    return NextResponse.json({
      success: true,
      attendance: [],
      stats: { totalPresent: 0, totalLate: 0, totalOnLeave: 0, totalAbsent: 0, avgWorkingHours: 0 },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { getTenantContext, assertEmployeeInTenant } = await import('@/lib/tenant');
    const { isAdminOrHR } = await import('@/lib/rbac');
    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    const dateStr = body.date || new Date().toISOString().split('T')[0];

    const ownEmpId = user.employeeProfile?.id || user.employeeId;
    if (user.role === 'EMPLOYEE' && body.employeeId && body.employeeId !== ownEmpId && body.employeeId !== user.employeeProfile?.id && body.employeeId !== user.employeeId) {
      return NextResponse.json({ error: 'Forbidden: Employees can only log their own attendance.' }, { status: 403 });
    }
    if (user.role === 'CLIENT' && body.employeeId && tenantContext?.clientDocId) {
      const allowed = await assertEmployeeInTenant(body.employeeId, tenantContext.clientDocId);
      if (!allowed) {
        return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization.' }, { status: 403 });
      }
    } else if (!isAdminOrHR(user.role) && user.role !== 'CLIENT' && user.role !== 'EMPLOYEE') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Resolve employee in database
    const targetEmpIdentifier = user.role === 'EMPLOYEE' ? ownEmpId : (body.employeeId || ownEmpId);
    let employee = await prisma.employee.findFirst({
      where: {
        OR: [
          ...(isValidObjectId(targetEmpIdentifier) ? [{ id: targetEmpIdentifier }] : []),
          ...(targetEmpIdentifier ? [{ employeeId: targetEmpIdentifier }] : []),
          ...(user.role === 'EMPLOYEE' ? [{ userId: user.id }] : []),
        ],
      },
    });

    if (!employee) {
      return NextResponse.json({ error: 'Employee not found in organization master' }, { status: 404 });
    }

    const now = new Date();
    const action = body.action || (body.checkOutTime ? 'CHECK_OUT' : 'CHECK_IN');

    const { getEffectiveWorkPolicy } = await import('@/lib/work-policy');
    const { calculateAttendanceMetrics } = await import('@/lib/attendance-calculator');
    const basePolicy = await getEffectiveWorkPolicy({
      employeeId: employee.id,
      clientId: employee.clientId || undefined,
    });
    const workPolicy = {
      ...basePolicy,
      ...(employee.shiftStartTime ? { shiftStartTime: employee.shiftStartTime } : {}),
      ...(employee.shiftEndTime ? { shiftEndTime: employee.shiftEndTime } : {}),
    };

    // Check existing attendance record in DB
    const attendanceRecord = await prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: dateStr,
        },
      },
      include: { breaks: true },
    });

    if (action === 'CHECK_OUT') {
      const checkIn = body.checkInTime
        ? new Date(body.checkInTime)
        : (attendanceRecord?.checkInTime || new Date(now.getTime() - 8 * 3600 * 1000));
      const checkOut = body.checkOutTime ? new Date(body.checkOutTime) : now;
      const metrics = calculateAttendanceMetrics({
        attendance: {
          checkInTime: checkIn,
          checkOutTime: checkOut,
          breaks: attendanceRecord?.breaks || [],
          status: body.status || attendanceRecord?.status || 'PRESENT',
        },
        policy: workPolicy,
      });

      const savedRecord = await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: employee.id, date: dateStr } },
        create: {
          employeeId: employee.id,
          date: dateStr,
          checkInTime: checkIn,
          checkOutTime: checkOut,
          status: body.status || metrics.status,
          isLate: metrics.isLate,
          totalWorkMinutes: metrics.netWorkMinutes,
          overtimeMinutes: body.overtimeMinutes ?? metrics.overtimeMinutes,
          remarks: body.remarks,
        },
        update: {
          checkInTime: checkIn,
          checkOutTime: checkOut,
          isLate: metrics.isLate,
          totalWorkMinutes: metrics.netWorkMinutes,
          overtimeMinutes: body.overtimeMinutes ?? metrics.overtimeMinutes,
          status: body.status || attendanceRecord?.status || metrics.status,
          remarks: body.remarks || attendanceRecord?.remarks,
        },
        include: { breaks: true },
      });

      return NextResponse.json({
        success: true,
        message: 'Checked out successfully and persisted to database',
        attendance: savedRecord,
      });
    }

    // Direct Status Update / Check In (PRESENT, ABSENT, HALF_DAY, LATE, WFH, etc.)
    const checkIn = body.checkInTime ? new Date(body.checkInTime) : now;
    const checkOut = body.checkOutTime ? new Date(body.checkOutTime) : (attendanceRecord?.checkOutTime || null);
    const metrics = calculateAttendanceMetrics({
      attendance: {
        checkInTime: body.status === 'ABSENT' ? null : checkIn,
        checkOutTime: body.status === 'ABSENT' ? null : checkOut,
        breaks: attendanceRecord?.breaks || [],
        status: body.status || 'PRESENT',
      },
      policy: workPolicy,
    });
    const status = body.status || metrics.status;
    const workMinutes =
      body.totalWorkMinutes ??
      (checkOut && metrics.netWorkMinutes > 0
        ? metrics.netWorkMinutes
        : status === 'PRESENT' || status === 'LATE' || status === 'WFH'
        ? 480
        : status === 'HALF_DAY'
        ? 240
        : 0);

    const savedRecord = await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: employee.id, date: dateStr } },
      create: {
        employeeId: employee.id,
        date: dateStr,
        checkInTime: status === 'ABSENT' ? null : checkIn,
        checkOutTime: checkOut,
        status,
        isLate: status === 'ABSENT' ? false : metrics.isLate,
        totalWorkMinutes: workMinutes,
        overtimeMinutes: body.overtimeMinutes ?? metrics.overtimeMinutes,
        remarks: body.remarks,
      },
      update: {
        checkInTime: status === 'ABSENT' ? null : checkIn,
        checkOutTime: checkOut,
        status,
        isLate: status === 'ABSENT' ? false : metrics.isLate,
        totalWorkMinutes: workMinutes,
        overtimeMinutes: body.overtimeMinutes ?? attendanceRecord?.overtimeMinutes ?? metrics.overtimeMinutes,
        remarks: body.remarks || attendanceRecord?.remarks,
      },
      include: { breaks: true },
    });

    return NextResponse.json({
      success: true,
      message: `Attendance recorded (${status}) successfully in database`,
      attendance: savedRecord,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
