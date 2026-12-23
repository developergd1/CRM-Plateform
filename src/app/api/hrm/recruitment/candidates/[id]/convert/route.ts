import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canConvertCandidate, isAdmin, hasAdminPermission } from '@/lib/rbac';
import { checkModuleAccess, getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { sanitizeError } from '@/lib/api-guard';
import { convertCandidateToEmployee } from '@/services/hrm/recruitment.service';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canConvertCandidate(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only administrators or clients can onboard/convert candidates into EMS' },
        { status: 403 }
      );
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'hrm-recruitment')) {
      return NextResponse.json(
        { error: "Forbidden: Missing delegated permission 'hrm-recruitment'" },
        { status: 403 }
      );
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const tenantContext = await getTenantContext(req);
    if (!tenantContext?.isAdmin) {
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Tenant context missing' }, { status: 403 });
      }
      const cand = await prisma.candidate.findUnique({
        where: { id: params.id },
        include: { opening: { include: { requisition: { select: { requestedById: true } } } } },
      });
      if (!cand) {
        return NextResponse.json({ error: 'Candidate not found' }, { status: 404 });
      }
      if (cand.opening?.requisition?.requestedById !== user.id) {
        return NextResponse.json({ error: 'Forbidden: Candidate does not belong to your organization' }, { status: 403 });
      }
    }
    const body = await req.json().catch(() => ({}));

    const result = await convertCandidateToEmployee(
      params.id,
      {
        joiningDate: body.joiningDate,
        departmentId: body.departmentId,
        designation: body.designation,
        offeredCtc: body.offeredCtc ? Number(body.offeredCtc) : undefined,
        bankAccountNumber: body.bankAccountNumber,
        bankIfscCode: body.bankIfscCode,
        panNumber: body.panNumber,
        defaultPassword: body.defaultPassword,
        clientId: tenantContext?.clientDocId || null,
      },
      {
        id: user.id,
        fullName: user.fullName || 'Administrator',
      }
    );

    return NextResponse.json({
      ...result,
      message: `Candidate successfully converted into EMS Master Employee ${result.employeeId}`,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to convert candidate');
  }
}
