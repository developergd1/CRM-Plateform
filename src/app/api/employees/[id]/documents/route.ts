import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { prisma, getEmployeeLookup, isValidObjectId } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';
import { isSafeDocumentUrl, sanitizeError } from '@/lib/api-guard';
import { logAuditEvent } from '@/lib/audit';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = params;
    const employee = await prisma.employee.findFirst({
      where: getEmployeeLookup(id),
    });

    if (!employee) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

    const isSelf = user.employeeId === employee.employeeId;
    let isClientEmployer = false;
    if (user.role === 'CLIENT' && employee.clientId) {
      if (user.parentClientId && user.parentClientId === employee.clientId) {
        isClientEmployer = true;
      } else {
        const clientRecord = await prisma.client.findFirst({
          where: {
            OR: [
              { userId: user.id },
              ...(user.clientId ? [{ clientId: user.clientId }] : []),
              ...(isValidObjectId(user.clientId) ? [{ id: user.clientId }] : []),
              ...(user.parentClientId ? [{ clientId: user.parentClientId }] : []),
              ...(isValidObjectId(user.parentClientId) ? [{ id: user.parentClientId }] : []),
              ...(user.parentUserId ? [{ userId: user.parentUserId }] : []),
            ],
          },
          select: { id: true },
        });
        if (clientRecord && clientRecord.id === employee.clientId) {
          isClientEmployer = true;
        }
      }
    }

    if (!isAdminOrHR(user.role) && !isSelf && !isClientEmployer) {
      return NextResponse.json({ error: 'Permission denied. You cannot view other employees’ KYC documents.' }, { status: 403 });
    }

    const documents = await prisma.employeeDocument.findMany({
      where: { employeeId: employee.id },
      include: {
        accessLogs: {
          orderBy: { accessedAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, documents });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = params;
    const employee = await prisma.employee.findFirst({
      where: getEmployeeLookup(id),
    });

    if (!employee) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

    const isSelf = user.employeeId === employee.employeeId;
    let isClientEmployer = false;
    if (user.role === 'CLIENT' && employee.clientId) {
      if (user.parentClientId && user.parentClientId === employee.clientId) {
        isClientEmployer = true;
      } else {
        const clientRecord = await prisma.client.findFirst({
          where: {
            OR: [
              { userId: user.id },
              ...(user.clientId ? [{ clientId: user.clientId }] : []),
              ...(isValidObjectId(user.clientId) ? [{ id: user.clientId }] : []),
              ...(user.parentClientId ? [{ clientId: user.parentClientId }] : []),
              ...(isValidObjectId(user.parentClientId) ? [{ id: user.parentClientId }] : []),
              ...(user.parentUserId ? [{ userId: user.parentUserId }] : []),
            ],
          },
          select: { id: true },
        });
        if (clientRecord && clientRecord.id === employee.clientId) {
          isClientEmployer = true;
        }
      }
    }

    if (!isAdminOrHR(user.role) && !isSelf && !isClientEmployer) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const data = await req.json();
    const {
      documentType,
      title,
      fileName = 'document.pdf',
      fileUrl,
      fileSizeBytes = 0,
      mimeType = 'application/pdf',
      contentBase64,
    } = data;

    if (!documentType || !title) {
      return NextResponse.json({ error: 'Document type and title are required' }, { status: 400 });
    }
    const safeFileName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_') || 'document.pdf';
    const ALLOWED_MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    const normalizedMime = String(mimeType || 'application/pdf').toLowerCase();
    if (!ALLOWED_MIMES.includes(normalizedMime)) {
      return NextResponse.json({ error: 'Only PDF, PNG, and JPG documents are allowed.' }, { status: 400 });
    }

    let decodedBuffer: Buffer | null = null;
    let verifiedSizeBytes = Number(fileSizeBytes) || 0;
    if (contentBase64 && typeof contentBase64 === 'string') {
      const cleanB64 = contentBase64.includes(',') ? contentBase64.split(',').pop()! : contentBase64;
      decodedBuffer = Buffer.from(cleanB64, 'base64');
      verifiedSizeBytes = decodedBuffer.byteLength;
      if (verifiedSizeBytes === 0 || verifiedSizeBytes > 2 * 1024 * 1024) {
        return NextResponse.json({ error: 'Uploaded file must be between 1 byte and 2 MB.' }, { status: 400 });
      }
      // Verify file signature magic bytes against declared MIME type
      const isPdf = decodedBuffer.slice(0, 4).toString('ascii') === '%PDF';
      const isPng = decodedBuffer[0] === 0x89 && decodedBuffer[1] === 0x50 && decodedBuffer[2] === 0x4e && decodedBuffer[3] === 0x47;
      const isJpg = decodedBuffer[0] === 0xff && decodedBuffer[1] === 0xd8 && decodedBuffer[2] === 0xff;
      if ((normalizedMime === 'application/pdf' && !isPdf) || (normalizedMime === 'image/png' && !isPng) || ((normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') && !isJpg)) {
        return NextResponse.json({ error: 'File signature does not match declared file format.' }, { status: 400 });
      }
    }

    const resolvedStoragePath = fileUrl ? String(fileUrl).trim() : `/vault/employees/${employee.employeeId}/${safeFileName}`;
    if (!isSafeDocumentUrl(resolvedStoragePath)) {
      return NextResponse.json({ error: 'Invalid or unsafe document path/URL.' }, { status: 400 });
    }

    const docCount = await prisma.employeeDocument.count({ where: { employeeId: employee.id } });
    const documentId = `DOC-${employee.employeeId}-${documentType.toUpperCase().replace(/\s+/g, '_')}-${docCount + 1}`;

    const newDoc = await prisma.employeeDocument.create({
      data: {
        documentId,
        employeeId: employee.id,
        documentType,
        title: String(title).trim(),
        fileStoragePath: resolvedStoragePath,
        mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
        fileSizeBytes: verifiedSizeBytes,
        verificationStatus: 'PENDING_VERIFICATION',
      },
    });

    if (decodedBuffer) {
      await prisma.systemSetting.upsert({
        where: { key: `DOC_BLOB_${newDoc.id}` },
        update: {
          value: JSON.stringify({
            fileName: safeFileName,
            mimeType: newDoc.mimeType,
            size: verifiedSizeBytes,
            contentBase64: decodedBuffer.toString('base64'),
          }),
          updatedAt: new Date(),
        },
        create: {
          key: `DOC_BLOB_${newDoc.id}`,
          value: JSON.stringify({
            fileName: safeFileName,
            mimeType: newDoc.mimeType,
            size: verifiedSizeBytes,
            contentBase64: decodedBuffer.toString('base64'),
          }),
          category: 'DOCUMENT_STORAGE',
          description: `Verified document stream for ${documentId}`,
        },
      });
    }

    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId,
      action: 'UPLOAD_KYC_DOCUMENT',
      entityType: 'DOCUMENT',
      entityId: documentId,
      newData: { documentId, documentType, employeeId: employee.employeeId },
      ipAddress: ip,
      status: 'SUCCESS',
    });

    return NextResponse.json({ success: true, document: newDoc }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
