import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { canManageSalaryStructure, isAdmin, hasAdminPermission } from '@/lib/rbac';
import { requireClientOrAdmin, requireAdminAccess, sanitizeError } from '@/lib/api-guard';
import { checkModuleAccess } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { logAuditEvent } from '@/lib/audit';
import { getSalaryComponents, getSalaryStructures } from '@/services/hrm/payroll.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const forbidden = requireClientOrAdmin(user, 'HRM', 'payroll_admin');
    if (forbidden) return forbidden;

    const [components, structures] = await Promise.all([
      getSalaryComponents(),
      getSalaryStructures(),
    ]);

    return NextResponse.json({
      success: true,
      components,
      structures,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch salary structures');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!canManageSalaryStructure(user.role)) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges' }, { status: 403 });
    }
    if (isAdmin(user.role) && !hasAdminPermission(user, 'payroll_admin')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'payroll_admin'" }, { status: 403 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const body = await req.json();

    if (body.target === 'COMPONENT') {
      if (!body.code?.trim() || !body.name?.trim()) {
        return NextResponse.json({ error: 'Code and Name are required' }, { status: 400 });
      }
      const cleanCode = body.code.trim().toUpperCase().replace(/\s+/g, '_');
      const existing = await prisma.salaryComponent.findFirst({ where: { code: cleanCode } });
      if (existing) {
        return NextResponse.json({ error: `Component code "${cleanCode}" already exists` }, { status: 409 });
      }

      const maxOrder = await prisma.salaryComponent.count();
      const created = await prisma.salaryComponent.create({
        data: {
          code: cleanCode,
          name: body.name.trim(),
          type: body.type === 'DEDUCTION' ? 'DEDUCTION' : 'EARNING',
          calculationType: ['PERCENTAGE', 'FIXED', 'FORMULA'].includes(body.calculationType)
            ? body.calculationType
            : 'FIXED',
          percentageValue:
            body.calculationType === 'PERCENTAGE' && body.percentageValue !== undefined
              ? Number(body.percentageValue)
              : null,
          isTaxable: Boolean(body.isTaxable),
          isStatutory: Boolean(body.isStatutory),
          calculationPriority: maxOrder + 1,
          isActive: true,
        },
      });

      await logAuditEvent({
        actorUserId: user.id,
        action: 'CREATE',
        entityType: 'PAYROLL',
        entityId: created.id,
        reason: `Created salary component ${created.code} (${created.name})`,
      });

      return NextResponse.json({ success: true, component: created });
    }

    // Default: Create Salary Structure
    if (!body.code?.trim() || !body.name?.trim()) {
      return NextResponse.json({ error: 'Structure Code and Name are required' }, { status: 400 });
    }

    const cleanCode = body.code.trim().toUpperCase().replace(/\s+/g, '-');
    const existingStruct = await prisma.salaryStructure.findFirst({ where: { code: cleanCode } });
    if (existingStruct) {
      return NextResponse.json({ error: `Structure code "${cleanCode}" already exists` }, { status: 409 });
    }

    const componentIds: string[] = Array.isArray(body.componentIds) ? body.componentIds : [];
    const created = await prisma.salaryStructure.create({
      data: {
        code: cleanCode,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        isActive: true,
      },
    });

    for (const compId of componentIds) {
      await prisma.salaryStructureComponent.create({
        data: {
          structureId: created.id,
          componentId: compId,
          defaultAmount: 0,
        },
      });
    }

    await logAuditEvent({
      actorUserId: user.id,
      action: 'CREATE',
      entityType: 'PAYROLL',
      entityId: created.id,
      reason: `Created salary structure ${created.code} (${created.name})`,
    });

    return NextResponse.json({ success: true, structure: created });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const forbidden = requireAdminAccess(user, 'payroll_admin');
    if (forbidden) return forbidden;

    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    if (body.target === 'COMPONENT') {
      const updated = await prisma.salaryComponent.update({
        where: { id: body.id },
        data: {
          ...(body.name ? { name: body.name.trim() } : {}),
          ...(body.type ? { type: body.type === 'DEDUCTION' ? 'DEDUCTION' : 'EARNING' } : {}),
          ...(body.calculationType ? { calculationType: body.calculationType } : {}),
          percentageValue:
            body.calculationType === 'PERCENTAGE' && body.percentageValue !== undefined
              ? Number(body.percentageValue)
              : null,
          ...(body.isTaxable !== undefined ? { isTaxable: Boolean(body.isTaxable) } : {}),
          ...(body.isStatutory !== undefined ? { isStatutory: Boolean(body.isStatutory) } : {}),
        },
      });

      await logAuditEvent({
        actorUserId: user.id,
        action: 'UPDATE',
        entityType: 'PAYROLL',
        entityId: updated.id,
        reason: `Updated salary component ${updated.code}`,
      });

      return NextResponse.json({ success: true, component: updated });
    }

    // Update Salary Structure
    const updated = await prisma.salaryStructure.update({
      where: { id: body.id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        description: body.description?.trim() || null,
      },
    });

    if (Array.isArray(body.componentIds)) {
      await prisma.salaryStructureComponent.deleteMany({
        where: { structureId: body.id },
      });
      for (const compId of body.componentIds) {
        await prisma.salaryStructureComponent.create({
          data: {
            structureId: body.id,
            componentId: compId,
            defaultAmount: 0,
          },
        });
      }
    }

    await logAuditEvent({
      actorUserId: user.id,
      action: 'UPDATE',
      entityType: 'PAYROLL',
      entityId: updated.id,
      reason: `Updated salary structure ${updated.code}`,
    });

    return NextResponse.json({ success: true, structure: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
