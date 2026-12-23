import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hrmStore, HrmWorkflow } from '@/lib/hrmStore';
import { requireSession, requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getTenantContext } from '@/lib/tenant';
import { logAuditEvent } from '@/lib/audit';

const WORKFLOWS_KEY = 'HRM_WORKFLOWS_ENGINE';
const CUSTOM_FIELDS_KEY = 'HRM_CUSTOM_FIELDS_ENGINE';

const DEFAULT_CUSTOM_FIELDS = [
  { id: 'cf-1', tenantId: 'ten-growth-india', entity: 'EMPLOYEE', label: 'Emergency Blood Group', type: 'SELECT', required: true },
  { id: 'cf-2', tenantId: 'ten-growth-india', entity: 'EMPLOYEE', label: 'LinkedIn Profile URL', type: 'TEXT', required: false },
  { id: 'cf-3', tenantId: 'ten-growth-india', entity: 'CANDIDATE', label: 'Expected Notice Period (Days)', type: 'NUMBER', required: true },
];

async function loadPersistedWorkflows(): Promise<HrmWorkflow[]> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: WORKFLOWS_KEY } });
  if (!setting?.value) {
    const seeded = [...hrmStore.workflows];
    await prisma.systemSetting.upsert({
      where: { key: WORKFLOWS_KEY },
      update: { value: JSON.stringify(seeded) },
      create: { key: WORKFLOWS_KEY, value: JSON.stringify(seeded), category: 'HRM_ENGINE', description: 'Persisted HRM approval workflows' },
    });
    return seeded;
  }
  return JSON.parse(setting.value);
}

async function savePersistedWorkflows(workflows: HrmWorkflow[]) {
  await prisma.systemSetting.upsert({
    where: { key: WORKFLOWS_KEY },
    update: { value: JSON.stringify(workflows), updatedAt: new Date() },
    create: { key: WORKFLOWS_KEY, value: JSON.stringify(workflows), category: 'HRM_ENGINE', description: 'Persisted HRM approval workflows' },
  });
}

async function loadPersistedCustomFields(): Promise<any[]> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: CUSTOM_FIELDS_KEY } });
  if (!setting?.value) {
    await prisma.systemSetting.upsert({
      where: { key: CUSTOM_FIELDS_KEY },
      update: { value: JSON.stringify(DEFAULT_CUSTOM_FIELDS) },
      create: { key: CUSTOM_FIELDS_KEY, value: JSON.stringify(DEFAULT_CUSTOM_FIELDS), category: 'HRM_ENGINE', description: 'Persisted HRM custom form fields' },
    });
    return DEFAULT_CUSTOM_FIELDS;
  }
  return JSON.parse(setting.value);
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req);
    if (auth.error) return auth.error;
    const forbidden = requireClientOrAdmin(auth.user, 'HRM', 'hrm-workflows');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);
    const requestedTenantId = searchParams.get('tenantId') || 'ten-growth-india';
    const tenantId = tenantContext?.isAdmin
      ? requestedTenantId
      : (tenantContext?.clientDocId || 'ten-growth-india');

    const [allWorkflows, allCustomFields] = await Promise.all([
      loadPersistedWorkflows(),
      loadPersistedCustomFields(),
    ]);

    const workflows = allWorkflows.filter((w) => w.tenantId === tenantId);
    const customFields = allCustomFields.filter((cf) => !cf.tenantId || cf.tenantId === tenantId || tenantId === 'ten-growth-india');

    return NextResponse.json({
      success: true,
      workflows,
      customFields,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch workflows');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSession(req);
    if (auth.error) return auth.error;
    const forbidden = requireClientOrAdmin(auth.user, 'HRM', 'hrm-workflows');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const body = await req.json();
    const tenantId = tenantContext?.isAdmin
      ? (body.tenantId || 'ten-growth-india')
      : (tenantContext?.clientDocId || 'ten-growth-india');

    if (body.action === 'ADD_CUSTOM_FIELD') {
      if (!body.label || !String(body.label).trim()) {
        return NextResponse.json({ error: 'Field label is required' }, { status: 400 });
      }
      const existing = await loadPersistedCustomFields();
      const newField = {
        id: `cf-${Date.now()}`,
        tenantId,
        entity: String(body.entity || 'EMPLOYEE').toUpperCase(),
        label: String(body.label).trim(),
        type: String(body.type || 'TEXT').toUpperCase(),
        required: Boolean(body.required),
      };
      existing.push(newField);
      await prisma.systemSetting.upsert({
        where: { key: CUSTOM_FIELDS_KEY },
        update: { value: JSON.stringify(existing), updatedAt: new Date() },
        create: { key: CUSTOM_FIELDS_KEY, value: JSON.stringify(existing), category: 'HRM_ENGINE', description: 'Persisted HRM custom form fields' },
      });
      return NextResponse.json({ success: true, field: newField });
    }

    const allWorkflows = await loadPersistedWorkflows();

    if (body.action === 'TEST_EXECUTE') {
      const wf = allWorkflows.find((w) => w.id === body.workflowId && w.tenantId === tenantId);
      if (!wf) {
        return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
      }

      const executionLog = {
        workflowId: wf.id,
        workflowTitle: wf.title,
        triggeredAt: new Date().toISOString(),
        eventReceived: wf.triggerEvent,
        conditionMet: true,
        stepsExecuted: wf.steps.map((s, idx) => ({
          step: idx + 1,
          name: s.stepName,
          approver: s.approverRole,
          status: 'PENDING_ACTION',
          deadline: `Within ${s.timeoutHours}h`,
        })),
        actionScheduled: wf.action.details,
        notificationsDispatched: wf.notifications.map((n) => ({
          target: n.targetRole,
          channel: n.channel,
          preview: n.message,
        })),
      };

      await logAuditEvent({
        actorUserId: auth.user.id,
        actorEmployeeId: auth.user.employeeId || auth.user.clientId || 'ADMIN',
        action: 'SIMULATE_WORKFLOW',
        entityType: 'CONFIGURATION',
        entityId: wf.id,
        reason: `Simulated workflow execution: ${wf.title}`,
      });

      return NextResponse.json({
        success: true,
        simulation: executionLog,
        message: `Workflow "${wf.title}" evaluated and executed successfully!`,
      });
    }

    if (!body.title || !body.triggerEvent) {
      return NextResponse.json({ error: 'Title and Trigger Event are required' }, { status: 400 });
    }

    const ALLOWED_TRIGGERS: HrmWorkflow['triggerEvent'][] = [
      'LEAVE_APPLIED',
      'ATTENDANCE_LATE',
      'CANDIDATE_HIRED',
      'ASSET_ALLOCATED',
      'TICKET_CREATED',
    ];
    const cleanTrigger = String(body.triggerEvent).trim() as HrmWorkflow['triggerEvent'];
    if (!ALLOWED_TRIGGERS.includes(cleanTrigger)) {
      return NextResponse.json({ error: 'Unsupported workflow trigger event' }, { status: 400 });
    }

    const newWf: HrmWorkflow = {
      id: `wf-${Date.now()}`,
      tenantId,
      title: String(body.title).trim(),
      triggerEvent: cleanTrigger,
      condition: body.condition || { field: 'value', operator: 'GREATER_THAN', value: 0 },
      steps: body.steps || [{ stepName: 'Management Signoff', approverRole: 'MANAGER', timeoutHours: 24 }],
      action: body.action || { type: 'UPDATE_RECORD', details: 'Auto update employee record.' },
      notifications: body.notifications || [
        { targetRole: 'EMPLOYEE', channel: 'EMAIL', message: 'Workflow step completed.' },
      ],
      isActive: true,
    };

    allWorkflows.unshift(newWf);
    await savePersistedWorkflows(allWorkflows);

    return NextResponse.json({
      success: true,
      workflow: newWf,
      message: 'New dynamic workflow rule compiled and persisted to database',
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to process workflow request');
  }
}
