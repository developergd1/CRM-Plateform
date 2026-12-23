import { NextRequest, NextResponse } from 'next/server';
import { prisma, getEmployeeLookup } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, isAdminOrHR, isManagerOrAbove, hasAdminPermission } from '@/lib/rbac';
import { getTenantContext } from '@/lib/tenant';
import { requireAdminAccess, sanitizeError } from '@/lib/api-guard';
import { logAuditEvent } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (isAdmin(user.role) && !hasAdminPermission(user, 'employees')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'employees'" }, { status: 403 });
    }

    const where: any = {};
    if (user.role === 'CLIENT') {
      const tenantContext = await getTenantContext(req);
      if (!tenantContext?.clientDocId) {
        return NextResponse.json({ success: true, assets: [] });
      }
      where.assignedEmployee = { clientId: tenantContext.clientDocId };
    } else if (!isManagerOrAbove(user.role)) {
      const emp = user.employeeId
        ? await prisma.employee.findUnique({ where: { employeeId: user.employeeId }, select: { id: true } })
        : null;
      if (!emp) {
        return NextResponse.json({ success: true, assets: [] });
      }
      where.assignedEmployeeId = emp.id;
    }

    const assets = await prisma.asset.findMany({
      where,
      include: {
        assignedEmployee: {
          select: {
            employeeId: true,
            fullName: true,
            designation: true,
          },
        },
      },
      orderBy: { assetTag: 'asc' },
    });

    return NextResponse.json({ success: true, assets });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch assets');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isAdminOrHR(user.role)) {
      return NextResponse.json({ error: 'Permission denied. Only HR and Admin can register assets.' }, { status: 403 });
    }
    const adminForbidden = requireAdminAccess(user, 'employees');
    if (adminForbidden) return adminForbidden;

    const data = await req.json();
    const { name, assetType = 'LAPTOP', serialNumber, assignedEmployeeId, condition = 'GOOD', notes } = data;

    if (!name || !serialNumber) {
      return NextResponse.json({ error: 'Asset Name and Serial Number are required' }, { status: 400 });
    }

    const totalAssets = await prisma.asset.count();
    const prefix = assetType === 'LAPTOP' ? 'LAP' : assetType === 'MOBILE_DEVICE' ? 'MOB' : 'AST';
    const assetTag = `AST-${prefix}-${(totalAssets + 1).toString().padStart(3, '0')}`;

    let targetEmpId: string | null = null;
    if (assignedEmployeeId) {
      const emp = await prisma.employee.findFirst({
        where: getEmployeeLookup(assignedEmployeeId),
      });
      if (emp) targetEmpId = emp.id;
    }

    const asset = await prisma.asset.create({
      data: {
        assetTag,
        name: name.trim(),
        assetType,
        serialNumber: serialNumber.trim(),
        assignedEmployeeId: targetEmpId,
        assignedDate: targetEmpId ? new Date() : null,
        condition,
        status: targetEmpId ? 'ALLOCATED' : 'IN_STOCK',
        notes,
      },
      include: {
        assignedEmployee: { select: { employeeId: true, fullName: true } },
      },
    });

    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId,
      action: 'REGISTER_ASSET',
      entityType: 'ASSET',
      entityId: asset.assetTag,
      newData: { assetTag: asset.assetTag, name: asset.name, serialNumber: asset.serialNumber },
      ipAddress: ip,
      status: 'SUCCESS',
    });

    return NextResponse.json({ success: true, asset });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
