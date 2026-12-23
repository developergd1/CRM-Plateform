import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { checkModuleAccess, getTenantContext, assertEmployeeInTenant } from '@/lib/tenant';
import { isAdmin, hasAdminPermission } from '@/lib/rbac';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { prisma } from '@/lib/prisma';
import {
  getPerformanceCycles,
  createPerformanceCycle,
  getEmployeeGoals,
  createGoal,
  updateGoalProgress,
  submitPerformanceReview,
  getPerformanceReviews,
} from '@/services/hrm/performance.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;
    if (isAdmin(user.role) && !hasAdminPermission(user, 'hrm-performance')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'hrm-performance'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const clientDocId = tenantContext?.isAdmin ? null : (tenantContext?.clientDocId || '000000000000000000000000');

    const { searchParams } = new URL(req.url);
    let employeeId = searchParams.get('employeeId');
    const cycleId = searchParams.get('cycleId') || undefined;

    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      if (employeeId && employeeId !== ownEmpId && employeeId !== user.employeeProfile?.id && employeeId !== user.employeeId) {
        return NextResponse.json({ error: 'Permission denied. You can only view your own performance records.' }, { status: 403 });
      }
      employeeId = ownEmpId || null;
    } else if (clientDocId && employeeId && !(await assertEmployeeInTenant(employeeId, clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
    }

    const [cycles, goals, allReviews] = await Promise.all([
      getPerformanceCycles(),
      getEmployeeGoals({ employeeId: employeeId || undefined, clientId: clientDocId }),
      getPerformanceReviews({ cycleId, clientId: clientDocId }),
    ]);

    // Role-based review filtering
    const reviews = user.role === 'EMPLOYEE'
      ? allReviews.filter((r: any) => r.employeeId === (user.employeeProfile?.id || user.employeeId) || r.employee?.employeeId === user.employeeId)
      : allReviews;

    return NextResponse.json({
      success: true,
      cycles,
      goals,
      reviews,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch performance data');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;
    if (isAdmin(user.role) && !hasAdminPermission(user, 'hrm-performance')) {
      return NextResponse.json({ error: "Forbidden: Missing delegated permission 'hrm-performance'" }, { status: 403 });
    }

    const tenantContext = await getTenantContext(req);
    const body = await req.json();

    if (body.type === 'UPDATE_PROGRESS') {
      if (!body.goalId) {
        return NextResponse.json({ error: 'Missing goalId' }, { status: 400 });
      }
      const existingGoal = await prisma.goal.findUnique({
        where: { id: body.goalId },
        include: { employee: { select: { id: true, clientId: true } } },
      });
      if (!existingGoal) {
        return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
      }
      if (user.role === 'EMPLOYEE') {
        const ownEmpId = user.employeeProfile?.id || user.employeeId;
        if (existingGoal.employeeId !== ownEmpId) {
          return NextResponse.json({ error: 'Forbidden: You can only update progress on your own goals' }, { status: 403 });
        }
      } else if (tenantContext?.clientDocId && existingGoal.employee?.clientId !== tenantContext.clientDocId) {
        return NextResponse.json({ error: 'Forbidden: Goal does not belong to your organization' }, { status: 403 });
      }

      const goal = await updateGoalProgress(
        body.goalId,
        Number(body.currentValue),
        {
          id: user.id,
          fullName: user.fullName || 'User',
        }
      );
      return NextResponse.json({ success: true, goal });
    }

    if (body.type === 'REVIEW') {
      let targetEmpId = body.employeeId || user.employeeProfile?.id || user.employeeId;
      let managerRating = body.managerRating !== undefined ? Number(body.managerRating) : undefined;
      let managerComments = body.managerComments;

      if (user.role === 'EMPLOYEE') {
        const ownEmpId = user.employeeProfile?.id || user.employeeId;
        if (body.employeeId && body.employeeId !== ownEmpId && body.employeeId !== user.employeeProfile?.id && body.employeeId !== user.employeeId) {
          return NextResponse.json({ error: 'Permission denied. Employees cannot review other personnel.' }, { status: 403 });
        }
        targetEmpId = ownEmpId;
        managerRating = undefined;
        managerComments = undefined;
      } else if (tenantContext?.clientDocId && targetEmpId && !(await assertEmployeeInTenant(targetEmpId, tenantContext.clientDocId))) {
        return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
      }

      const review = await submitPerformanceReview(
        {
          cycleId: body.cycleId,
          employeeId: targetEmpId,
          selfRating: body.selfRating !== undefined ? Number(body.selfRating) : undefined,
          selfComments: body.selfComments,
          managerRating,
          managerComments,
        },
        {
          id: user.id,
          fullName: user.fullName || 'Reviewer',
          role: user.role,
        }
      );
      return NextResponse.json({ success: true, review });
    }

    if (body.type === 'CYCLE') {
      const cycleForbidden = requireClientOrAdmin(user, 'HRM', 'hrm-performance');
      if (cycleForbidden) return cycleForbidden;

      const cycle = await createPerformanceCycle(
        {
          title: body.title,
          startDate: body.startDate,
          endDate: body.endDate,
          description: body.description,
        } as any,
        {
          id: user.id,
          fullName: user.fullName || 'HR Manager',
        }
      );
      return NextResponse.json({ success: true, cycle });
    }

    // Default: Create Goal
    let targetEmployeeId = body.employeeId || user.employeeProfile?.id || user.employeeId;
    if (user.role === 'EMPLOYEE') {
      const ownEmpId = user.employeeProfile?.id || user.employeeId;
      if (body.employeeId && body.employeeId !== ownEmpId && body.employeeId !== user.employeeProfile?.id && body.employeeId !== user.employeeId) {
        return NextResponse.json({ error: 'Permission denied. You cannot create goals for another employee.' }, { status: 403 });
      }
      targetEmployeeId = ownEmpId;
    } else if (tenantContext?.clientDocId && targetEmployeeId && !(await assertEmployeeInTenant(targetEmployeeId, tenantContext.clientDocId))) {
      return NextResponse.json({ error: 'Forbidden: Employee does not belong to your organization' }, { status: 403 });
    }

    if (!targetEmployeeId || !body.title) {
      return NextResponse.json({ error: 'Missing employeeId or title' }, { status: 400 });
    }

    const goal = await createGoal(
      {
        employeeId: targetEmployeeId,
        title: body.title,
        description: body.description,
        category: body.category || 'INDIVIDUAL',
        targetMetric: body.targetMetric || 'PERCENT',
        startValue: Number(body.startValue) || 0,
        targetValue: Number(body.targetValue) || 100,
        currentValue: Number(body.currentValue) || 0,
        startDate: body.startDate || new Date().toISOString(),
        targetDate: body.targetDate || new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        keyResults: body.keyResults,
      } as any,
      {
        id: user.id,
        fullName: user.fullName || 'User',
      }
    );

    return NextResponse.json({ success: true, goal });
  } catch (error) {
    return sanitizeError(error, 'Failed to process performance request');
  }
}
