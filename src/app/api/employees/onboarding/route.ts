import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getTenantContext } from '@/lib/tenant';

const DRAFTS_KEY = 'EMS_ONBOARDING_DRAFTS';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const forbidden = requireClientOrAdmin(user, undefined, 'hrm-lifecycle');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const setting = await prisma.systemSetting.findUnique({ where: { key: DRAFTS_KEY } });
    const allDrafts: any[] = setting?.value ? JSON.parse(setting.value) : [];
    const drafts = tenantContext?.isAdmin
      ? allDrafts
      : allDrafts.filter((d: any) => d.clientId && d.clientId === tenantContext?.clientDocId);

    return NextResponse.json({ success: true, drafts });
  } catch (err) {
    return sanitizeError(err, 'Failed to fetch onboarding drafts');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const forbidden = requireClientOrAdmin(user, undefined, 'hrm-lifecycle');
    if (forbidden) return forbidden;

    const { searchParams } = new URL(req.url);
    const draftId = searchParams.get('id');
    if (!draftId) return NextResponse.json({ error: 'Draft ID is required' }, { status: 400 });

    const tenantContext = await getTenantContext(req);
    const setting = await prisma.systemSetting.findUnique({ where: { key: DRAFTS_KEY } });
    if (setting?.value) {
      const existing: any[] = JSON.parse(setting.value);
      const target = existing.find((d: any) => d.id === draftId);
      if (target && !tenantContext?.isAdmin && target.clientId !== tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Draft belongs to another organization' }, { status: 403 });
      }
      const drafts = existing.filter((d: any) => d.id !== draftId);
      await prisma.systemSetting.update({
        where: { key: DRAFTS_KEY },
        data: { value: JSON.stringify(drafts) },
      });
    }

    return NextResponse.json({ success: true, message: 'Draft removed successfully' });
  } catch (err) {
    return sanitizeError(err, 'Failed to delete onboarding draft');
  }
}
