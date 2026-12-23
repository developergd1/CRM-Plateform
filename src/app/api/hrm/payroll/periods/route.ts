import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canProcessPayroll, isAdmin, hasAdminPermission } from '@/lib/rbac';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getPayrollPeriods, createPayrollPeriod } from '@/services/hrm/payroll.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const forbidden = requireClientOrAdmin(user, 'HRM', 'payroll_admin');
    if (forbidden) return forbidden;

    const { getTenantContext } = await import('@/lib/tenant');
    const tenantContext = await getTenantContext(req);
    if (!tenantContext?.isAdmin && !tenantContext?.clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Tenant context missing' }, { status: 403 });
    }
    const periods = await getPayrollPeriods(tenantContext?.clientDocId);
    return NextResponse.json({ success: true, periods });
  } catch (error) {
    return sanitizeError(error, 'Failed to load payroll periods');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canProcessPayroll(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'payroll_admin')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'payroll_admin'" }, { status: 403 });
    }

    const { getTenantContext, checkModuleAccess } = await import('@/lib/tenant');
    const moduleForbidden = checkModuleAccess(user, 'HRM');
    if (moduleForbidden) return moduleForbidden;

    const tenantContext = await getTenantContext(req);
    if (!tenantContext?.isAdmin && !tenantContext?.clientDocId) {
      return NextResponse.json({ error: 'Forbidden: Tenant context missing' }, { status: 403 });
    }
    const body = await req.json();
    const month = Number(body.month);
    const year = Number(body.year);

    if (!month || !year || month < 1 || month > 12) {
      return NextResponse.json({ error: 'Invalid month (1-12) or year' }, { status: 400 });
    }

    const period = await createPayrollPeriod(
      month,
      year,
      {
        id: user.id,
        fullName: user.fullName || 'Payroll Officer',
      },
      tenantContext?.clientDocId
    );

    return NextResponse.json({ success: true, period });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
