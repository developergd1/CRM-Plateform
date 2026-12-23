import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getOffboardings, initiateOffboarding, updateOffboardingClearance } from '@/lib/services/ems-service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requireClientOrAdmin(user, undefined, 'hrm-lifecycle');
    if (forbidden) return forbidden;

    const { getTenantContext } = await import('@/lib/tenant');
    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const clientId = user.role === 'CLIENT' ? (tenantContext?.clientDocId || user.clientId) : (searchParams.get('clientId') || undefined);
    const stage = searchParams.get('stage') || undefined;

    const offboardings = await getOffboardings({ clientId, stage });
    return NextResponse.json({ success: true, offboardings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requireClientOrAdmin(user, undefined, 'hrm-lifecycle');
    if (forbidden) return forbidden;

    const body = await req.json();
    const { employeeId, exitType, exitReason, noticeDate, lastWorkingDay, exitNotes } = body;

    if (!employeeId || !exitType || !exitReason || !noticeDate || !lastWorkingDay) {
      return NextResponse.json({ error: 'Employee, exit type, reason, notice date, and last working day are required.' }, { status: 400 });
    }

    if (user.role === 'CLIENT') {
      const { getTenantContext, assertEmployeeInTenant } = await import('@/lib/tenant');
      const tenantContext = await getTenantContext(req);
      if (!tenantContext?.clientDocId || !(await assertEmployeeInTenant(employeeId, tenantContext.clientDocId))) {
        return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization.' }, { status: 403 });
      }
    }

    const record = await initiateOffboarding(
      { employeeId, exitType, exitReason, noticeDate, lastWorkingDay, exitNotes },
      user
    );

    return NextResponse.json({
      success: true,
      message: `Offboarding initiated for ${record.employeeName} (${record.employeeDisplayId}).`,
      offboarding: record,
    });
  } catch (err) {
    return sanitizeError(err, 'Failed to initiate offboarding');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requireClientOrAdmin(user, undefined, 'hrm-lifecycle');
    if (forbidden) return forbidden;

    const body = await req.json();
    const { id: rawId, caseId, clearances, ...updates } = body;
    const id = rawId || caseId;

    if (!id) return NextResponse.json({ error: 'Offboarding ID is required' }, { status: 400 });

    const normalizedUpdates = { ...updates };
    if (clearances && typeof clearances === 'object') {
      if (typeof clearances.clientRelease === 'boolean') {
        normalizedUpdates.clientReleaseStatus = clearances.clientRelease ? 'CLEARED' : 'PENDING';
      }
      if (typeof clearances.managerKT === 'boolean') {
        normalizedUpdates.managerClearance = clearances.managerKT ? 'CLEARED' : 'PENDING';
      }
      if (typeof clearances.tasksHandover === 'boolean') {
        normalizedUpdates.taskHandoverStatus = clearances.tasksHandover ? 'COMPLETED' : 'PENDING';
      }
      if (typeof clearances.assetReturn === 'boolean') {
        normalizedUpdates.assetReturnStatus = clearances.assetReturn ? 'RETURNED' : 'PENDING';
      }
      if (typeof clearances.documentsRelieving === 'boolean') {
        normalizedUpdates.documentClearance = clearances.documentsRelieving ? 'CLEARED' : 'PENDING';
      }
    }

    if (user.role === 'CLIENT') {
      const { getTenantContext } = await import('@/lib/tenant');
      const tenantContext = await getTenantContext(req);
      const clientOffboardings = tenantContext?.clientDocId
        ? await getOffboardings({ clientId: tenantContext.clientDocId })
        : [];
      const belongs = clientOffboardings.some((o) => o.id === id || o.offboardingId === id);
      if (!belongs) {
        return NextResponse.json({ error: 'Forbidden: Offboarding record does not belong to your organization.' }, { status: 403 });
      }
    }

    const updated = await updateOffboardingClearance(id, normalizedUpdates, user);
    return NextResponse.json({
      success: true,
      message: 'Offboarding clearances updated successfully.',
      offboarding: updated,
    });
  } catch (err) {
    return sanitizeError(err, 'Failed to update offboarding clearance');
  }
}
