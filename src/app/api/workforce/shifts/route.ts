import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, isAdminOrHR, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';
import { sanitizeError } from '@/lib/api-guard';
import { getShiftPolicies, saveShiftPolicy, deleteShiftPolicy } from '@/lib/services/ems-service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const clientId = tenantContext?.isAdmin
      ? (searchParams.get('clientId') || undefined)
      : (tenantContext?.clientDocId || undefined);

    const shifts = await getShiftPolicies({ clientId });
    return NextResponse.json({ success: true, shifts });
  } catch (err) {
    return sanitizeError(err, 'Failed to fetch shifts');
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
    if (!body.name || !body.startTime || !body.endTime) {
      return NextResponse.json({ error: 'Shift name, start time, and end time are required.' }, { status: 400 });
    }

    // Client users can only configure client-specific shifts for their company
    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Client tenant context required' }, { status: 403 });
      }
      body.clientId = tenantContext.clientDocId;
    }

    const saved = await saveShiftPolicy(body, user);
    return NextResponse.json({
      success: true,
      message: `Shift policy '${saved.name}' saved successfully.`,
      shift: saved,
    });
  } catch (err) {
    return sanitizeError(err, 'Failed to save shift policy');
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
    if (!id) return NextResponse.json({ error: 'Shift ID is required' }, { status: 400 });

    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      const allShifts = await getShiftPolicies();
      const target = allShifts.find((s) => s.id === id);
      if (!target || !tenantContext?.clientDocId || target.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Cannot delete shifts belonging to another organization or global templates' }, { status: 403 });
      }
    }

    const deleted = await deleteShiftPolicy(id, user);
    return NextResponse.json({ success: deleted, message: 'Shift policy removed successfully.' });
  } catch (err) {
    return sanitizeError(err, 'Failed to delete shift policy');
  }
}
