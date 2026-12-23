import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, isAdminOrHR, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { sanitizeError } from '@/lib/api-guard';
import { calculateTimesheets, approveTimesheet } from '@/lib/services/ems-service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (isAdmin(user.role) && !hasAdminPermission(user, 'workforce-timesheets')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'workforce-timesheets'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const periodType = (searchParams.get('periodType') || 'MONTHLY') as 'DAILY' | 'WEEKLY' | 'MONTHLY';
    const periodIdentifier = searchParams.get('period') || new Date().toISOString().substring(0, 7);
    const clientId = user.role === 'CLIENT' ? (tenantContext?.clientDocId || undefined) : (searchParams.get('clientId') || undefined);
    if (user.role === 'CLIENT' && !clientId) {
      return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
    }

    let employeeId = searchParams.get('employeeId') || undefined;
    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeProfileId;
      if (!ownEmpId) {
        return NextResponse.json({ success: true, timesheets: [], periodIdentifier, periodType });
      }
      employeeId = ownEmpId;
    }

    const timesheets = await calculateTimesheets({
      periodType,
      periodIdentifier,
      clientId,
      employeeId,
    });

    return NextResponse.json({ success: true, timesheets, periodIdentifier, periodType });
  } catch (err) {
    return sanitizeError(err, 'Failed to fetch timesheets');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Permission denied. Timesheet approval requires supervisor or administrator authority.' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'workforce-timesheets')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'workforce-timesheets'" }, { status: 403 });
    }

    const body = await req.json();
    const { timesheetId, remarks } = body;

    if (!timesheetId) return NextResponse.json({ error: 'Timesheet ID is required' }, { status: 400 });

    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      // Timesheet ID format: TS-<employeeDisplayId>-<periodIdentifier>
      const empCodeMatch = String(timesheetId).match(/^TS-(GI-EMP-\d+)-/);
      const targetEmpCode = empCodeMatch?.[1];
      if (!tenantContext?.clientDocId || !targetEmpCode || !(await assertEmployeeInTenant(targetEmpCode, tenantContext.clientDocId))) {
        return NextResponse.json({ error: 'Forbidden: Timesheet does not belong to an employee in your organization' }, { status: 403 });
      }
    }

    const result = await approveTimesheet(timesheetId, user, remarks);
    return NextResponse.json({
      message: `Timesheet ${timesheetId} approved successfully.`,
      ...result,
    });
  } catch (err) {
    return sanitizeError(err, 'Failed to approve timesheet');
  }
}
