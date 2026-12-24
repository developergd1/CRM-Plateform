import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { hasAdminPermission, isAdminOrHR } from '@/lib/rbac';
import { prisma } from '@/lib/prisma';
import { getHrmConfiguration, updateHrmConfiguration } from '@/services/hrm/config.service';
import { getClientAttendancePolicy } from '@/services/hrm/attendance-sync.service';
import { getTenantContext } from '@/lib/tenant';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const tenantContext = await getTenantContext(req);
    const [config, policy] = await Promise.all([
      getHrmConfiguration(tenantContext?.clientDocId),
      getClientAttendancePolicy(tenantContext?.clientDocId),
    ]);

    return NextResponse.json({
      success: true,
      config: {
        ...config,
        autoMarkAbsent: policy.autoMarkAbsent,
        holdZeroAttendancePay: policy.holdZeroAttendancePay,
        halfDayRatio: policy.halfDayRatio,
        workDays: policy.workDays,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Forbidden: Configuration requires Admin, HR, or Client role' }, { status: 403 });
    }
    if (isAdminOrHR(user.role) && !hasAdminPermission(user, 'hrm-configuration')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'hrm-configuration'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const targetClientId = tenantContext?.isAdmin ? (tenantContext?.clientDocId || null) : tenantContext?.clientDocId;
    const body = await req.json();

    const config = await updateHrmConfiguration(
      {
        workingDaysPerMonth: body.workingDaysPerMonth !== undefined ? Number(body.workingDaysPerMonth) : undefined,
        lopPolicy: body.lopPolicy,
        overtimeRatePerHour: body.overtimeRatePerHour !== undefined ? Number(body.overtimeRatePerHour) : undefined,
        overtimeMultiplier: body.overtimeMultiplier !== undefined ? Number(body.overtimeMultiplier) : undefined,
      },
      targetClientId,
      user
    );

    // Persist extra attendance/LOP automation toggles in orgMeta
    const policy = await getClientAttendancePolicy(targetClientId);
    const nextMeta = {
      ...(policy.orgMeta || {}),
      ...(body.autoMarkAbsent !== undefined ? { autoMarkAbsent: Boolean(body.autoMarkAbsent) } : {}),
      ...(body.holdZeroAttendancePay !== undefined ? { holdZeroAttendancePay: Boolean(body.holdZeroAttendancePay) } : {}),
      ...(body.halfDayRatio !== undefined ? { halfDayRatio: Number(body.halfDayRatio) } : {}),
    };

    await prisma.$runCommandRaw({
      update: 'HrmConfiguration',
      updates: [{ q: { _id: { $oid: config.id } }, u: { $set: { orgMeta: JSON.stringify(nextMeta) } } }],
    });

    return NextResponse.json({
      success: true,
      config: {
        ...config,
        autoMarkAbsent: nextMeta.autoMarkAbsent !== false,
        holdZeroAttendancePay: nextMeta.holdZeroAttendancePay !== false,
        halfDayRatio: typeof nextMeta.halfDayRatio === 'number' ? nextMeta.halfDayRatio : 0.5,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
