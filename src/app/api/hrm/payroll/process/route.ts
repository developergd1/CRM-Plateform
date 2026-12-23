import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canProcessPayroll, isAdmin, hasAdminPermission } from '@/lib/rbac';
import { processPayrollPeriod } from '@/services/hrm/payroll.service';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canProcessPayroll(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to process payroll' }, { status: 403 });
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
    if (!body.periodId) {
      return NextResponse.json({ error: 'Missing periodId' }, { status: 400 });
    }

    const processedPeriod = await processPayrollPeriod(
      body.periodId,
      {
        id: user.id,
        fullName: user.fullName || 'Payroll Specialist',
        role: user.role,
      },
      tenantContext?.clientDocId
    );

    return NextResponse.json({
      success: true,
      message: 'Payroll processed successfully. Attendance, leaves, and deductions ingested.',
      period: processedPeriod,
    });
  } catch (error: any) {
    const msg = error.message || 'Internal Server Error';
    if (msg.includes('not found')) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg.toLowerCase().includes('finalized') || msg.toLowerCase().includes('immutable')) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
