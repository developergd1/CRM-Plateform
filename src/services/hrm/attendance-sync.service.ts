import { prisma, resolveEmployeeObjectId } from '@/lib/prisma';
import { getHolidays } from '@/lib/services/ems-service';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Reads client orgMeta from HrmConfiguration (autoMarkAbsent, holdZeroAttendancePay, workDays, halfDayRatio).
 */
export async function getClientAttendancePolicy(clientId?: string | null) {
  let cfg = await prisma.hrmConfiguration.findFirst({
    where: clientId ? { clientId } : { clientId: null },
  });
  if (!cfg && clientId) {
    cfg = await prisma.hrmConfiguration.findFirst({ where: { clientId: null } });
  }

  let orgMeta: any = {};
  if (cfg) {
    try {
      const rawCfg = (await prisma.$runCommandRaw({
        find: 'HrmConfiguration',
        filter: { _id: { $oid: cfg.id } },
        limit: 1,
      })) as any;
      const doc = rawCfg?.cursor?.firstBatch?.[0];
      if (doc?.orgMeta) {
        orgMeta = typeof doc.orgMeta === 'string' ? JSON.parse(doc.orgMeta) : doc.orgMeta;
      }
    } catch {
      orgMeta = {};
    }
  }

  return {
    configId: cfg?.id || null,
    workingDaysPerMonth: cfg?.workingDaysPerMonth || 26,
    lopPolicy: (cfg?.lopPolicy as 'WORKING_DAYS' | 'CALENDAR_DAYS' | 'PAYABLE_DAYS') || 'WORKING_DAYS',
    overtimeRatePerHour: cfg?.overtimeRatePerHour || 250,
    overtimeMultiplier: cfg?.overtimeMultiplier || 1.5,
    workDays:
      Array.isArray(orgMeta.workDays) && orgMeta.workDays.length > 0
        ? (orgMeta.workDays as string[])
        : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    autoMarkAbsent: orgMeta.autoMarkAbsent !== false, // default true
    holdZeroAttendancePay: orgMeta.holdZeroAttendancePay !== false, // default true
    halfDayRatio: typeof orgMeta.halfDayRatio === 'number' ? orgMeta.halfDayRatio : 0.5,
    orgMeta,
  };
}

/**
 * Automatically inserts ABSENT attendance rows for active employees who missed
 * scheduled working days (up to yesterday) without a punch-in or approved paid leave.
 * Idempotent: never overwrites existing Attendance rows.
 */
export async function syncAutoAbsentAttendance(options?: {
  clientId?: string | null;
  employeeId?: string | null;
  year?: number;
  month?: number;
}): Promise<number> {
  const now = new Date();
  const year = options?.year || now.getFullYear();
  const month = options?.month || now.getMonth() + 1;
  const monthStr = String(month).padStart(2, '0');
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthStartStr = `${year}-${monthStr}-01`;
  const monthEndStr = `${year}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`;

  // Yesterday YYYY-MM-DD (so today's active shift is not prematurely marked absent mid-day)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (monthStartStr > yesterdayStr) return 0;

  let resolvedEmpId: string | null = null;
  if (options?.employeeId) {
    resolvedEmpId = (await resolveEmployeeObjectId(options.employeeId)) || options.employeeId;
  }

  const empWhere: any = {
    status: 'ACTIVE',
    employeeId: { not: 'GI-EMP-000001' },
    ...(options?.clientId ? { clientId: options.clientId } : {}),
    ...(resolvedEmpId ? { id: resolvedEmpId } : {}),
  };

  const employees = await prisma.employee.findMany({
    where: empWhere,
    select: { id: true, clientId: true, joiningDate: true },
  });
  if (employees.length === 0) return 0;

  // Cache policy and holidays per clientId
  const policyCache = new Map<string, Awaited<ReturnType<typeof getClientAttendancePolicy>>>();
  const holidayCache = new Map<string, Set<string>>();
  let createdCount = 0;

  for (const emp of employees) {
    const cacheKey = emp.clientId || 'GLOBAL';
    let policy = policyCache.get(cacheKey);
    if (!policy) {
      policy = await getClientAttendancePolicy(emp.clientId);
      policyCache.set(cacheKey, policy);
    }

    if (!policy.autoMarkAbsent) continue;

    let holidayDates = holidayCache.get(cacheKey);
    if (!holidayDates) {
      const holidays = await getHolidays({ year, clientId: emp.clientId || undefined });
      holidayDates = new Set(holidays.map((h) => h.date));
      holidayCache.set(cacheKey, holidayDates);
    }

    const workDaySet = new Set(policy.workDays.map((d) => d.toLowerCase()));
    const joiningStr = emp.joiningDate
      ? new Date(emp.joiningDate).toISOString().split('T')[0]
      : monthStartStr;

    const [existingAtt, approvedLeaves] = await Promise.all([
      prisma.attendance.findMany({
        where: { employeeId: emp.id, date: { startsWith: `${year}-${monthStr}` } },
        select: { date: true },
      }),
      prisma.leaveRequest.findMany({
        where: {
          employeeId: emp.id,
          status: 'APPROVED',
          startDate: { lte: monthEndStr },
          endDate: { gte: monthStartStr },
        },
        select: { startDate: true, endDate: true, leaveType: true },
      }),
    ]);

    const existingDates = new Set(existingAtt.map((a) => a.date));
    const paidLeaveDates = new Set<string>();
    const unpaidLeaveDates = new Set<string>();

    for (const lv of approvedLeaves) {
      const effStart = lv.startDate > monthStartStr ? lv.startDate : monthStartStr;
      const effEnd = lv.endDate < monthEndStr ? lv.endDate : monthEndStr;
      const cur = new Date(`${effStart}T00:00:00`);
      const endD = new Date(`${effEnd}T00:00:00`);
      const isUnpaid = lv.leaveType === 'UNPAID' || lv.leaveType === 'LOP';
      while (cur <= endD) {
        const dStr = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        if (isUnpaid) unpaidLeaveDates.add(dStr);
        else paidLeaveDates.add(dStr);
        cur.setDate(cur.getDate() + 1);
      }
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
      if (dateStr > yesterdayStr) break;
      if (dateStr < joiningStr) continue;
      if (existingDates.has(dateStr)) continue;

      const dt = new Date(`${dateStr}T00:00:00`);
      const dayName = DAY_NAMES[dt.getDay()];
      if (!workDaySet.has(dayName)) continue;
      if (holidayDates.has(dateStr)) continue;

      if (paidLeaveDates.has(dateStr)) continue;

      const remarks = unpaidLeaveDates.has(dateStr)
        ? 'Approved Unpaid Leave (LOP)'
        : 'Auto-marked Absent (No Punch-In)';

      try {
        await prisma.attendance.create({
          data: {
            employeeId: emp.id,
            date: dateStr,
            status: 'ABSENT',
            isLate: false,
            isEarlyCheckout: false,
            totalWorkMinutes: 0,
            totalBreakMinutes: 0,
            overtimeMinutes: 0,
            remarks,
          },
        });
        createdCount++;
      } catch {
        // Ignore duplicate unique constraint if concurrent request inserted it
      }
    }
  }

  return createdCount;
}
