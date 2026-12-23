import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { requireClientOrAdmin, isSafeDocumentUrl, sanitizeError } from '@/lib/api-guard';
import { checkModuleAccess, getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { isAdminOrHR } from '@/lib/rbac';
import {
  getHrPolicies,
  createHrPolicy,
  acknowledgeHrPolicy,
} from '@/services/hrm/experience.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const policies = await getHrPolicies();
    return NextResponse.json({ success: true, policies });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch HR policies');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const body = await req.json();

    if (body.type === 'ACKNOWLEDGE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      let targetEmpId = ownEmpId;
      if (isAdminOrHR(user.role) && body.employeeId) {
        targetEmpId = body.employeeId;
      } else if (user.role === 'CLIENT' && body.employeeId) {
        const tenantContext = await getTenantContext(req);
        if (!(await assertEmployeeInTenant(body.employeeId, tenantContext?.clientDocId))) {
          return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
        }
        targetEmpId = body.employeeId;
      }

      if (!body.policyId || !targetEmpId) {
        return NextResponse.json({ error: 'Missing policyId or employeeId' }, { status: 400 });
      }

      const ack = await acknowledgeHrPolicy(body.policyId, targetEmpId, {
        ipAddress: req.headers.get('x-forwarded-for') || undefined,
      });

      return NextResponse.json({ success: true, acknowledgment: ack });
    }

    // Creating a policy requires Admin/HR or Client organization privilege
    const forbidden = requireClientOrAdmin(user, 'HRM', 'hrm-configuration');
    if (forbidden) return forbidden;

    if (!body.title || !body.category || !body.content) {
      return NextResponse.json({ error: 'Missing title, category, or content' }, { status: 400 });
    }

    const docUrl = body.documentUrl || body.fileUrl;
    if (docUrl && !isSafeDocumentUrl(docUrl)) {
      return NextResponse.json({ error: 'Invalid or unsafe policy document URL' }, { status: 400 });
    }

    const policy = await createHrPolicy(
      {
        title: String(body.title).trim(),
        category: String(body.category).trim(),
        content: String(body.content),
        fileUrl: docUrl,
        requiresAck: Boolean(body.requiresAcknowledgment),
        effectiveDate: body.effectiveDate,
      } as any,
      {
        id: user.id,
        fullName: user.fullName || 'Compliance Officer',
      }
    );

    return NextResponse.json({ success: true, policy });
  } catch (error) {
    return sanitizeError(error, 'Failed to process HR policy request');
  }
}
