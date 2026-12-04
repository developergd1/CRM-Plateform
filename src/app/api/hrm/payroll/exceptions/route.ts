import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import {
  getPayrollExceptions,
  resolvePayrollException,
  waivePayrollException,
  scanPayrollPeriodExceptions,
} from '@/services/hrm/exception.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const periodId = searchParams.get('periodId') || undefined;

    const exceptions = await getPayrollExceptions(periodId, tenantContext?.clientDocId);
    return NextResponse.json({ success: true, exceptions });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Forbidden: Exception resolution requires Admin, HR, or Client role' }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    const { action, exceptionId, resolution, periodId } = body;

    if (tenantContext?.clientDocId) {
      if (exceptionId) {
        const exc = await prisma.payrollException.findUnique({
          where: { id: exceptionId },
          include: { employee: { select: { clientId: true } }, period: { select: { clientId: true } } },
        });
        const ownerClientId = exc?.employee?.clientId || exc?.period?.clientId;
        if (!exc || (ownerClientId && ownerClientId !== tenantContext.clientDocId)) {
          return NextResponse.json({ error: 'Forbidden: Exception does not belong to your organization' }, { status: 403 });
        }
      }
      if (periodId) {
        const p = await prisma.payrollPeriod.findUnique({ where: { id: periodId }, select: { clientId: true } });
        if (p?.clientId && p.clientId !== tenantContext.clientDocId) {
          return NextResponse.json({ error: 'Forbidden: Period does not belong to your organization' }, { status: 403 });
        }
      }
    }

    if (action === 'SCAN' && periodId) {
      const count = await scanPayrollPeriodExceptions(periodId);
      return NextResponse.json({ success: true, count, message: `Scanned and discovered ${count} exception(s)` });
    }

    if (action === 'RESOLVE' && exceptionId) {
      const updated = await resolvePayrollException(exceptionId, resolution || 'Resolved by administrative review', user);
      return NextResponse.json({ success: true, exception: updated });
    }

    if (action === 'WAIVE' && exceptionId) {
      const updated = await waivePayrollException(exceptionId, resolution || 'Waived by administrative override', user);
      return NextResponse.json({ success: true, exception: updated });
    }

    return NextResponse.json({ error: 'Invalid exception action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
