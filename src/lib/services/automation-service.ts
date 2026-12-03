import { prisma } from '@/lib/prisma';
import { sendNotification } from '@/lib/notifications';

export type AutomationEventType =
  | 'CLIENT_CREATED'
  | 'EMPLOYEE_ASSIGNED'
  | 'TASK_CREATED'
  | 'TASK_OVERDUE'
  | 'ATTENDANCE_LATE'
  | 'ATTENDANCE_ABSENT';

export interface AutomationActor {
  id?: string;
  name?: string;
  role?: string;
  isSystem?: boolean;
}

export interface AutomationPayload {
  entityType: string; // 'Attendance', 'Client', 'Employee', 'Task'
  entityId: string;
  data?: Record<string, any>;
  previousData?: Record<string, any>;
}

/**
 * Checks if an automation action has already executed for this entity within the specified window.
 * Ensures strict idempotency and zero spam.
 */
export async function isAutomationAlreadyExecuted(
  event: AutomationEventType,
  entityType: string,
  entityId: string,
  windowHours = 20
): Promise<boolean> {
  const since = new Date(Date.now() - windowHours * 3600 * 1000);
  const existing = await prisma.automationLog.findFirst({
    where: {
      event,
      entityType,
      entityId,
      status: 'SUCCESS',
      executedAt: { gte: since },
    },
  });
  return !!existing;
}

/**
 * Logs an automation execution in the immutable AutomationLog.
 */
export async function recordAutomationLog(params: {
  event: AutomationEventType;
  action: string;
  entityType: string;
  entityId: string;
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED';
  message?: string;
  metadata?: Record<string, any>;
}) {
  try {
    return await prisma.automationLog.create({
      data: {
        event: params.event,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        status: params.status,
        message: params.message || null,
        metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      },
    });
  } catch (err) {
    console.error('Failed to write AutomationLog:', err);
    return null;
  }
}

/**
 * Central automation engine dispatcher.
 */
export async function triggerAutomationEvent(
  event: AutomationEventType,
  payload: AutomationPayload,
  actor: AutomationActor = { isSystem: true, name: 'SYSTEM_AUTOMATION' }
) {
  try {
    switch (event) {
      // ----------------------------------------------------
      // WORKFORCE & ATTENDANCE ALERTS
      // ----------------------------------------------------
      case 'ATTENDANCE_LATE': {
        const alreadyFired = await isAutomationAlreadyExecuted(event, payload.entityType, payload.entityId, 12);
        if (alreadyFired) return;

        const att = await prisma.attendance.findUnique({
          where: { id: payload.entityId },
          include: { employee: { include: { reportingManager: true } } },
        });
        if (!att || !att.isLate) return;

        // If reporting manager exists, notify them
        if (att.employee.reportingManagerId) {
          await sendNotification({
            recipientId: att.employee.reportingManagerId,
            title: `⏱Late Arrival Alert: ${att.employee.fullName}`,
            message: `${att.employee.fullName} (${att.employee.employeeId}) punched in late today (${att.date}).`,
            category: 'ATTENDANCE',
            entityType: 'EMPLOYEE',
            entityId: att.employee.id,
          });
        }

        await recordAutomationLog({
          event,
          action: 'NOTIFY_LATE_ARRIVAL',
          entityType: payload.entityType,
          entityId: payload.entityId,
          status: 'SUCCESS',
          message: `Late arrival alert recorded for ${att.employee.fullName}.`,
        });
        break;
      }

      case 'ATTENDANCE_ABSENT': {
        const emp = await prisma.employee.findUnique({
          where: { id: payload.entityId },
          include: { reportingManager: true },
        });
        if (!emp) return;

        if (emp.reportingManagerId) {
          await sendNotification({
            recipientId: emp.reportingManagerId,
            title: `Unplanned Absence: ${emp.fullName}`,
            message: `No punch-in recorded for ${emp.fullName} today.`,
            category: 'ATTENDANCE',
            entityType: 'EMPLOYEE',
            entityId: emp.id,
          });
        }

        await recordAutomationLog({
          event,
          action: 'NOTIFY_ABSENCE',
          entityType: payload.entityType,
          entityId: payload.entityId,
          status: 'SUCCESS',
          message: `Absence alert recorded for ${emp.fullName}.`,
        });
        break;
      }

      default:
        console.warn(`Unhandled automation event: ${event}`);
    }
  } catch (error: any) {
    console.error(`Error executing automation event ${event}:`, error);
    await recordAutomationLog({
      event,
      action: 'EXECUTE_AUTOMATION',
      entityType: payload.entityType,
      entityId: payload.entityId,
      status: 'FAILED',
      message: error.message || 'Unknown automation error',
    });
  }
}
