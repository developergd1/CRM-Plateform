import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, isAdminOrHR, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';
import { sanitizeError } from '@/lib/api-guard';
import { getHolidays, saveHoliday, deleteHoliday } from '@/lib/services/ems-service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const year = parseInt(searchParams.get('year') || String(new Date().getFullYear()), 10);
    const clientId = tenantContext?.isAdmin
      ? (searchParams.get('clientId') || undefined)
      : (tenantContext?.clientDocId || undefined);

    const holidays = await getHolidays({ year, clientId });
    return NextResponse.json({ success: true, holidays, year });
  } catch (err) {
    return sanitizeError(err, 'Failed to fetch holidays');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'workforce-policy')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'workforce-policy'" }, { status: 403 });
    }

    const body = await req.json();
    if (!body.name || !body.date) {
      return NextResponse.json({ error: 'Holiday name and date (YYYY-MM-DD) are required.' }, { status: 400 });
    }

    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
      }
      body.clientId = tenantContext.clientDocId;
    }

    const saved = await saveHoliday(body, user);
    return NextResponse.json({
      success: true,
      message: `Holiday '${saved.name}' saved successfully.`,
      holiday: saved,
    });
  } catch (err) {
    return sanitizeError(err, 'Failed to save holiday');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isAdminOrHR(user.role) && user.role !== 'CLIENT') {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'workforce-policy')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'workforce-policy'" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Holiday ID is required' }, { status: 400 });

    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      const allHolidays = await getHolidays();
      const target = allHolidays.find((h) => h.id === id);
      if (!target || !tenantContext?.clientDocId || target.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Cannot delete holidays belonging to another organization or global templates' }, { status: 403 });
      }
    }

    const deleted = await deleteHoliday(id, user);
    return NextResponse.json({ success: deleted, message: 'Holiday removed successfully.' });
  } catch (err) {
    return sanitizeError(err, 'Failed to delete holiday');
  }
}
