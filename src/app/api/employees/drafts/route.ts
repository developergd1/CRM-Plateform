import { NextRequest, NextResponse } from 'next/server';
import { prisma, isValidObjectId, resolveClientObjectId } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';

const DRAFT_KEY = 'EMS_ONBOARDING_DRAFTS';

async function resolveTargetClientIdForUser(user: any): Promise<string | null> {
  if (user.role !== 'CLIENT') return null;
  const clientRecord = await prisma.client.findFirst({
    where: {
      OR: [
        { userId: user.id },
        ...(user.clientId ? [{ clientId: user.clientId }] : []),
        ...(isValidObjectId(user.clientId) ? [{ id: user.clientId }] : []),
        ...(user.parentClientId ? [{ clientId: user.parentClientId }] : []),
        ...(isValidObjectId(user.parentClientId) ? [{ id: user.parentClientId }] : []),
      ],
    },
  });
  return (
    clientRecord?.id ||
    (user.parentClientId ? await resolveClientObjectId(user.parentClientId) : null) ||
    (user.clientId ? await resolveClientObjectId(user.clientId) : null)
  );
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (user.role !== 'CLIENT' && !isAdminOrHR(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const draftSetting = await prisma.systemSetting.findUnique({ where: { key: DRAFT_KEY } });
    const allDrafts: any[] = draftSetting?.value ? JSON.parse(draftSetting.value) : [];

    let drafts = allDrafts;
    if (user.role === 'CLIENT') {
      const targetClientId = await resolveTargetClientIdForUser(user);
      drafts = allDrafts.filter(
        (d: any) =>
          (targetClientId && d.data?.targetClientId === targetClientId) ||
          (targetClientId && d.data?.clientId === targetClientId) ||
          d.createdById === user.id
      );
    }

    return NextResponse.json({ success: true, drafts });
  } catch (err: any) {
    console.error('[GET /api/employees/drafts] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (user.role !== 'CLIENT' && !isAdminOrHR(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const draftId = req.nextUrl.searchParams.get('id');
    if (!draftId) {
      return NextResponse.json({ error: 'Draft ID is required' }, { status: 400 });
    }

    const draftSetting = await prisma.systemSetting.findUnique({ where: { key: DRAFT_KEY } });
    const allDrafts: any[] = draftSetting?.value ? JSON.parse(draftSetting.value) : [];

    const target = allDrafts.find((d: any) => d.id === draftId);
    if (!target) {
      return NextResponse.json({ error: 'Draft not found' }, { status: 404 });
    }

    if (user.role === 'CLIENT') {
      const targetClientId = await resolveTargetClientIdForUser(user);
      const isOwner =
        (targetClientId && target.data?.targetClientId === targetClientId) ||
        (targetClientId && target.data?.clientId === targetClientId) ||
        target.createdById === user.id;
      if (!isOwner) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const remaining = allDrafts.filter((d: any) => d.id !== draftId);
    await prisma.systemSetting.upsert({
      where: { key: DRAFT_KEY },
      update: { value: JSON.stringify(remaining), updatedAt: new Date() },
      create: {
        key: DRAFT_KEY,
        value: JSON.stringify(remaining),
        category: 'EMS_ONBOARDING',
        description: 'Pending Employee Onboarding Drafts',
      },
    });

    return NextResponse.json({ success: true, message: 'Draft deleted successfully.' });
  } catch (err: any) {
    console.error('[DELETE /api/employees/drafts] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
