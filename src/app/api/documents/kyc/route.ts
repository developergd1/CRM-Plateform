import { NextRequest, NextResponse } from 'next/server';
import { prisma, getEmployeeLookup, getClientLookup } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, isAdminOrHR, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { isSafeDocumentUrl, sanitizeError } from '@/lib/api-guard';
import { logAuditEvent } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (isAdmin(user.role) && !hasAdminPermission(user, 'employees')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'employees'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const requestedEmployeeId = searchParams.get('employeeId');
    const clientId = user.role === 'CLIENT' ? (tenantContext?.clientDocId || undefined) : (searchParams.get('clientId') || undefined);
    const category = searchParams.get('category') || undefined;
    const status = searchParams.get('status') || undefined;

    const where: any = {};
    if (category && category !== 'ALL') where.documentType = category;
    if (status && status !== 'ALL') where.verificationStatus = status;

    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeProfileId;
      if (!ownEmpId) return NextResponse.json({ success: true, documents: [] });
      if (requestedEmployeeId && requestedEmployeeId !== ownEmpId && requestedEmployeeId !== user.employeeId) {
        return NextResponse.json({ error: 'Forbidden: You can only view your own KYC documents.' }, { status: 403 });
      }
      where.employeeId = ownEmpId;
    } else if (user.role === 'CLIENT') {
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
      }
      if (requestedEmployeeId) {
        if (!(await assertEmployeeInTenant(requestedEmployeeId, tenantContext.clientDocId))) {
          return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
        }
        const emp = await prisma.employee.findFirst({ where: getEmployeeLookup(requestedEmployeeId), select: { id: true } });
        if (!emp) return NextResponse.json({ success: true, documents: [] });
        where.employeeId = emp.id;
      } else {
        where.employee = { clientId: tenantContext.clientDocId };
      }
    } else if (requestedEmployeeId) {
      const emp = await prisma.employee.findFirst({ where: getEmployeeLookup(requestedEmployeeId), select: { id: true } });
      if (!emp) return NextResponse.json({ success: true, documents: [] });
      where.employeeId = emp.id;
    } else if (clientId && clientId !== 'ALL') {
      const client = await prisma.client.findFirst({ where: getClientLookup(clientId), select: { id: true } });
      if (!client) return NextResponse.json({ success: true, documents: [] });
      where.employee = { clientId: client.id };
    }

    const documents = await prisma.employeeDocument.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            fullName: true,
            designation: true,
            panMasked: true,
            aadhaarMasked: true,
            client: { select: { companyName: true, clientId: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return NextResponse.json({ success: true, documents });
  } catch (err: any) {
    console.error('Error fetching documents:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const {
      employeeId,
      documentType,
      title,
      fileStoragePath = '/vault/documents/secure-vault-doc.pdf',
      mimeType = 'application/pdf',
      fileSizeBytes = 245760,
      expiryDate,
    } = body;

    if (!employeeId || !documentType || !title) {
      return NextResponse.json({ error: 'Employee, document type, and title are required.' }, { status: 400 });
    }
    if (!isSafeDocumentUrl(fileStoragePath)) {
      return NextResponse.json({ error: 'Invalid or unsafe document file path/URL.' }, { status: 400 });
    }

    const employee = await prisma.employee.findFirst({ where: getEmployeeLookup(employeeId) });
    if (!employee) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeProfileId;
      if (!ownEmpId || employee.id !== ownEmpId) {
        return NextResponse.json({ error: 'Forbidden: You can only upload documents to your own profile.' }, { status: 403 });
      }
    } else if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      if (!tenantContext?.clientDocId || employee.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization.' }, { status: 403 });
      }
    } else if (!isAdminOrHR(user.role) || !hasAdminPermission(user, 'employees')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const docId = `DOC-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

    const newDoc = await prisma.employeeDocument.create({
      data: {
        documentId: docId,
        employeeId: employee.id,
        documentType,
        title,
        fileStoragePath,
        mimeType,
        fileSizeBytes,
        verificationStatus: 'PENDING_VERIFICATION',
        expiryDate: expiryDate ? new Date(expiryDate) : null,
      },
      include: { employee: true },
    });

    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId || 'ADMIN',
      action: 'UPLOAD_EMPLOYEE_DOCUMENT',
      entityType: 'DOCUMENT',
      entityId: newDoc.documentId,
      newData: { title, documentType, employeeId: employee.employeeId },
      status: 'SUCCESS',
    });

    return NextResponse.json({
      success: true,
      message: `Document '${title}' uploaded and submitted for KYC verification.`,
      document: newDoc,
    });
  } catch (err: any) {
    console.error('Error creating document:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Permission denied. Only Admins or Client Approvers can verify KYC documents.' }, { status: 403 });
    }

    const body = await req.json();
    const { documentId, status, rejectionReason } = body;

    if (!documentId || !status) {
      return NextResponse.json({ error: 'Document ID and verification status are required.' }, { status: 400 });
    }

    const existing = await prisma.employeeDocument.findFirst({
      where: { OR: [{ id: documentId }, { documentId }] },
      include: { employee: true },
    });
    if (!existing) return NextResponse.json({ error: 'Document not found' }, { status: 404 });

    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      if (!tenantContext?.clientDocId || existing.employee?.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Document does not belong to your organization.' }, { status: 403 });
      }
    } else if (!hasAdminPermission(user, 'employees')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updated = await prisma.employeeDocument.update({
      where: { id: existing.id },
      data: {
        verificationStatus: status, // VERIFIED, REJECTED, EXPIRED, PENDING_VERIFICATION
        verifiedById: `${user.fullName} (${user.employeeId || user.role})`,
        verifiedAt: new Date(),
        rejectionReason: status === 'REJECTED' ? (rejectionReason || 'Document details could not be validated') : null,
      },
      include: { employee: true },
    });

    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId || 'ADMIN',
      action: status === 'VERIFIED' ? 'VERIFY_DOCUMENT' : 'REJECT_DOCUMENT',
      entityType: 'DOCUMENT',
      entityId: updated.documentId,
      previousData: { verificationStatus: existing.verificationStatus },
      newData: { verificationStatus: status, rejectionReason },
      ipAddress: ip,
      status: 'SUCCESS',
    });

    return NextResponse.json({
      success: true,
      message: `Document status updated to ${status}.`,
      document: updated,
    });
  } catch (err: any) {
    console.error('Error updating document KYC status:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
