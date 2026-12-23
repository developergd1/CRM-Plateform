import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { checkModuleAccess, getTenantContext } from '@/lib/tenant';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { hrmStore, HrmShift } from '@/lib/hrmStore';

const HRM_SHIFTS_KEY = 'HRM_SHIFT_SCHEDULES';

async function loadPersistedShifts(): Promise<HrmShift[]> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: HRM_SHIFTS_KEY } });
  if (!setting?.value) {
    const seeded = [...hrmStore.shifts];
    await prisma.systemSetting.upsert({
      where: { key: HRM_SHIFTS_KEY },
      update: { value: JSON.stringify(seeded) },
      create: { key: HRM_SHIFTS_KEY, value: JSON.stringify(seeded), category: 'HRM_SHIFTS', description: 'Persisted HRM shift schedules' },
    });
    return seeded;
  }
  return JSON.parse(setting.value);
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const tenantId = tenantContext?.isAdmin
      ? (searchParams.get('tenantId') || 'ten-growth-india')
      : (tenantContext?.clientDocId || 'ten-growth-india');

    const [allShifts, empShifts] = await Promise.all([
      loadPersistedShifts(),
      prisma.employee.findMany({
        where: {
          status: 'ACTIVE',
          employeeId: { not: 'GI-EMP-000001' },
          ...(tenantId !== 'ten-growth-india' ? { clientId: tenantId } : { clientId: null }),
        },
        select: { shiftStartTime: true, shiftEndTime: true },
      }),
    ]);

    const shifts = allShifts
      .filter((s) => s.tenantId === tenantId)
      .map((s) => ({
        ...s,
        assignedEmployees: empShifts.filter(
          (e) => e.shiftStartTime === s.startTime && e.shiftEndTime === s.endTime
        ).length || s.assignedEmployees,
      }));

    return NextResponse.json({
      success: true,
      shifts,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to load shifts');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const forbidden = requireClientOrAdmin(user, 'HRM', 'hrm-shifts');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    const tenantId = tenantContext?.isAdmin
      ? (body.tenantId || 'ten-growth-india')
      : (tenantContext?.clientDocId || 'ten-growth-india');

    if (!body.name || !body.startTime || !body.endTime) {
      return NextResponse.json({ error: 'Name, Start Time and End Time are required' }, { status: 400 });
    }

    const newShift: HrmShift = {
      id: `sh-${Date.now()}`,
      tenantId,
      name: String(body.name).trim(),
      startTime: String(body.startTime).trim(),
      endTime: String(body.endTime).trim(),
      gracePeriodMinutes: Number(body.gracePeriodMinutes) || 15,
      assignedEmployees: 0,
      days: Array.isArray(body.days) ? body.days : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    };

    const allShifts = await loadPersistedShifts();
    allShifts.push(newShift);
    await prisma.systemSetting.upsert({
      where: { key: HRM_SHIFTS_KEY },
      update: { value: JSON.stringify(allShifts), updatedAt: new Date() },
      create: { key: HRM_SHIFTS_KEY, value: JSON.stringify(allShifts), category: 'HRM_SHIFTS', description: 'Persisted HRM shift schedules' },
    });

    return NextResponse.json({
      success: true,
      shift: newShift,
      message: 'New shift schedule created and persisted to database',
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to create shift');
  }
}
