import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, isAdminOrHR, hasAdminPermission } from '@/lib/rbac';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { createPayrollAdjustment, getPayrollAdjustments } from '@/services/hrm/adjustment.service';
import { checkModuleAccess, getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requireClientOrAdmin(user, 'HRM', 'payroll_admin');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    if (!tenantContext?.isAdmin && !tenantContext?.clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Tenant context missing' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);

    const employeeId = searchParams.get('employeeId') || undefined;
    const effectivePeriodCode = searchParams.get('periodCode') || undefined;
    const status = searchParams.get('status') || undefined;

    const adjustments = await getPayrollAdjustments({
      employeeId,
      effectivePeriodCode,
      status,
      clientId: tenantContext?.clientDocId,
    });

    return NextResponse.json({ success: true, adjustments });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch payroll adjustments');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Forbidden: Creating payroll adjustments requires HR, Client, or Admin role' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'payroll_admin')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'payroll_admin'" }, { status: 403 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const tenantContext = await getTenantContext(req);
    if (!tenantContext?.isAdmin && !tenantContext?.clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Tenant context missing' }, { status: 403 });
    }
    const body = await req.json();

    if (tenantContext?.clientDocId && body.employeeId && !(await assertEmployeeInTenant(body.employeeId, tenantContext.clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
    }

    const adjustment = await createPayrollAdjustment(
      {
        ...body,
        clientId: tenantContext?.isAdmin ? (body.clientId || null) : tenantContext?.clientDocId,
      },
      user
    );

    return NextResponse.json({ success: true, adjustment }, { status: 201 });
  } catch (error) {
    return sanitizeError(error, 'Failed to create payroll adjustment');
  }
}
