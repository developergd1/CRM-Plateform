import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { prisma, isValidObjectId } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const doc = await prisma.employeeDocument.findFirst({
      where: {
        OR: [
          ...(isValidObjectId(params.id) ? [{ id: params.id }] : []),
          { documentId: params.id },
        ],
      },
      include: { employee: true },
    });

    if (!doc || !doc.employee) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    const isSelf =
      user.employeeId === doc.employee.employeeId ||
      user.employeeProfile?.id === doc.employeeId;

    let isAllowed = isSelf;
    if (isAdminOrHR(user.role)) {
      isAllowed = hasAdminPermission(user, 'employees');
    } else if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      isAllowed = Boolean(tenantContext?.clientDocId && doc.employee.clientId === tenantContext.clientDocId);
    }

    if (!isAllowed) {
      return NextResponse.json({ error: 'Forbidden: You cannot access this document' }, { status: 403 });
    }

    const mode = new URL(req.url).searchParams.get('mode') === 'download' ? 'attachment' : 'inline';
    const blobSetting = await prisma.systemSetting.findUnique({
      where: { key: `DOC_BLOB_${doc.id}` },
    });

    if (!blobSetting?.value) {
      return NextResponse.json(
        {
          error: 'No binary file stream has been uploaded for this legacy metadata record yet. Re-upload the document to view or download.',
        },
        { status: 404 }
      );
    }

    const payload = JSON.parse(blobSetting.value);
    const buffer = Buffer.from(payload.contentBase64, 'base64');
    const safeName = path.basename(String(payload.fileName || `${doc.documentId}.pdf`)).replace(/[^a-zA-Z0-9._-]/g, '_');

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': payload.mimeType || doc.mimeType || 'application/pdf',
        'Content-Disposition': `${mode}; filename="${safeName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Document download error:', error);
    return NextResponse.json({ error: 'Failed to stream document' }, { status: 500 });
  }
}
