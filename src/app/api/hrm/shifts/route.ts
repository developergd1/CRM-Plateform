import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getTenantContext } from '@/lib/tenant';
import { hrmStore, HrmShift } from '@/lib/hrmStore';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const tenantId = tenantContext?.clientDocId || searchParams.get('tenantId') || 'ten-growth-india';

    const shifts = hrmStore.shifts.filter((s) => s.tenantId === tenantId);

    return NextResponse.json({
      success: true,
      shifts,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    const tenantId = tenantContext?.clientDocId || body.tenantId || 'ten-growth-india';

    if (!body.name || !body.startTime || !body.endTime) {
      return NextResponse.json({ error: 'Name, Start Time and End Time are required' }, { status: 400 });
    }

    const newShift: HrmShift = {
      id: `sh-${Date.now()}`,
      tenantId,
      name: body.name,
      startTime: body.startTime,
      endTime: body.endTime,
      gracePeriodMinutes: Number(body.gracePeriodMinutes) || 15,
      assignedEmployees: 0,
      days: body.days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    };

    hrmStore.shifts.push(newShift);

    return NextResponse.json({
      success: true,
      shift: newShift,
      message: 'New shift schedule created successfully',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
