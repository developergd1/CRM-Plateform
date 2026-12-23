import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { getTenantContext, checkModuleAccess } from '@/lib/tenant';
import { requireAdminAccess, requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getHrmConfiguration, updateHrmConfiguration } from '@/services/hrm/config.service';
import { hrmStore, HrmTenant } from '@/lib/hrmStore';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const modForbidden = checkModuleAccess(user, 'HRM');
    if (modForbidden) return modForbidden;

    const tenantContext = await getTenantContext(req);
    const { searchParams } = new URL(req.url);

    // Live Organization Units payload (real DB departments + counts, designations, and working days)
    if (searchParams.get('mode') === 'units') {
      const targetClientId = tenantContext?.clientDocId || null;
      const empWhere: any = {
        employeeId: { not: 'GI-EMP-000001' },
        ...(targetClientId ? { clientId: targetClientId } : {}),
      };

      const [employees, dbDepartments, hrmConfig] = await Promise.all([
        prisma.employee.findMany({
          where: empWhere,
          include: { department: true },
        }),
        prisma.department.findMany({ orderBy: { name: 'asc' } }),
        getHrmConfiguration(targetClientId),
      ]);

      // Read extra persisted org metadata (workDays, customDepartments, customDesignations) from HrmConfiguration
      let orgMeta: any = {};
      try {
        const rawCfg = (await prisma.$runCommandRaw({
          find: 'HrmConfiguration',
          filter: { _id: { $oid: hrmConfig.id } },
          limit: 1,
        })) as any;
        const doc = rawCfg?.cursor?.firstBatch?.[0];
        if (doc?.orgMeta) {
          orgMeta = typeof doc.orgMeta === 'string' ? JSON.parse(doc.orgMeta) : doc.orgMeta;
        }
      } catch {
        // fallback to defaults
      }

      const workDays: string[] =
        Array.isArray(orgMeta.workDays) && orgMeta.workDays.length > 0
          ? orgMeta.workDays
          : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

      // Build live department map from real onboarded employees + DB departments
      const deptMap = new Map<string, { id: string; name: string; code: string; manager: string; employees: number }>();

      for (const emp of employees) {
        const dName = (emp.department?.name || emp.departmentName || 'General').trim();
        const key = dName.toLowerCase();
        const existing = deptMap.get(key);
        if (existing) {
          if (emp.status === 'ACTIVE') existing.employees += 1;
        } else {
          const matchedDb = dbDepartments.find(
            (d) => d.id === emp.departmentId || d.name.toLowerCase() === key
          );
          deptMap.set(key, {
            id: matchedDb?.id || emp.departmentId || `dept-${key.replace(/[^a-z0-9]+/g, '-')}`,
            name: matchedDb?.name || dName,
            code: matchedDb?.code || dName.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'DEPT',
            manager: orgMeta.deptManagers?.[key] || 'Assigned Lead',
            employees: emp.status === 'ACTIVE' ? 1 : 0,
          });
        }
      }

      // Include any client-created departments stored in orgMeta.customDepartments even if 0 staff yet
      const customDepts: any[] = Array.isArray(orgMeta.customDepartments) ? orgMeta.customDepartments : [];
      for (const cd of customDepts) {
        const key = String(cd.name || '').trim().toLowerCase();
        if (key && !deptMap.has(key)) {
          deptMap.set(key, {
            id: cd.id,
            name: cd.name,
            code: cd.code,
            manager: cd.manager || 'Unassigned',
            employees: 0,
          });
        } else if (key && deptMap.has(key) && cd.manager && cd.manager !== 'Unassigned') {
          deptMap.get(key)!.manager = cd.manager;
        }
      }

      // Build live designations from onboarded employees + customDesignations
      const desigMap = new Map<string, { id: string; title: string; department: string; level: string; staffCount: number }>();
      for (const emp of employees) {
        const title = (emp.designation || '').trim();
        if (!title) continue;
        const key = title.toLowerCase();
        const existing = desigMap.get(key);
        if (existing) {
          existing.staffCount += 1;
        } else {
          const lower = key;
          const level =
            lower.includes('vp') || lower.includes('chief') || lower.includes('cto') || lower.includes('director') || lower.includes('head')
              ? 'Executive'
              : lower.includes('senior') || lower.includes('lead') || lower.includes('manager')
              ? 'Senior'
              : 'Mid-Level';
          desigMap.set(key, {
            id: `des-${key.replace(/[^a-z0-9]+/g, '-')}`,
            title,
            department: emp.department?.name || emp.departmentName || 'General',
            level,
            staffCount: 1,
          });
        }
      }

      const customDesigs: any[] = Array.isArray(orgMeta.customDesignations) ? orgMeta.customDesignations : [];
      for (const cdes of customDesigs) {
        const key = String(cdes.title || '').trim().toLowerCase();
        if (key && !desigMap.has(key)) {
          desigMap.set(key, {
            id: cdes.id,
            title: cdes.title,
            department: cdes.department || 'General',
            level: cdes.level || 'Mid-Level',
            staffCount: 0,
          });
        }
      }

      return NextResponse.json({
        success: true,
        workDays,
        workingDaysPerMonth: hrmConfig.workingDaysPerMonth || 26,
        departments: Array.from(deptMap.values()),
        designations: Array.from(desigMap.values()),
      });
    }
    
    // Full tenant directory requires Client or Admin access
    const forbidden = requireClientOrAdmin(user, 'HRM', 'hrm-organization');
    if (forbidden) return forbidden;

    // Fetch real clients from database
    const dbClients = await prisma.client.findMany({
      include: {
        _count: { select: { employees: true } },
      },
      orderBy: { companyName: 'asc' },
    });

    const clientTenants: HrmTenant[] = dbClients.map((c) => ({
      id: c.id,
      name: c.companyName,
      slug: (c.clientId || c.companyName).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      industry: c.industry || 'Client Organization',
      plan: c.subscriptionPlan || 'STANDARD',
      employeeCount: c._count.employees || 0,
      contactEmail: c.email || `contact@${c.clientId?.toLowerCase() || 'client'}.com`,
      timezone: 'Asia/Kolkata (IST)',
      currency: 'INR (₹)',
      workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      locations: [c.location || c.city || 'Headquarters'],
      holidays: [
        { name: 'Republic Day', date: '2026-01-26' },
        { name: 'Independence Day', date: '2026-08-15' },
      ],
      departments: [
        { id: `dept-${c.id}-1`, name: 'Operations', code: 'OPS', manager: c.contactPerson, employees: c._count.employees || 0 },
        { id: `dept-${c.id}-2`, name: 'Management', code: 'MGMT', manager: c.contactPerson, employees: 1 },
      ],
      designations: [
        { id: `des-${c.id}-1`, title: 'Managing Director', department: 'Management', level: 'Executive' },
        { id: `des-${c.id}-2`, title: 'Operations Specialist', department: 'Operations', level: 'Associate' },
      ],
    }));

    // If client user, return ONLY their own tenant (strictly never leak another client's tenant)
    if (user.role === 'CLIENT') {
      const targetId = tenantContext?.clientDocId;
      const myTenant = targetId ? clientTenants.find((t) => t.id === targetId) : null;
      return NextResponse.json({
        success: true,
        tenants: myTenant ? [myTenant] : [],
      });
    }

    // Live internal Growth India tenant computed from database employees + persisted custom orgs
    const [internalEmployees, customOrgsSetting] = await Promise.all([
      prisma.employee.findMany({
        where: { clientId: null, employeeId: { not: 'GI-EMP-000001' } },
        select: { departmentName: true, designation: true, status: true, location: true },
      }),
      prisma.systemSetting.findUnique({ where: { key: 'HRM_CUSTOM_ORGANIZATIONS' } }),
    ]);

    const internalDeptCounts = new Map<string, number>();
    for (const emp of internalEmployees) {
      const d = (emp.departmentName || 'General Operations').trim();
      internalDeptCounts.set(d, (internalDeptCounts.get(d) || 0) + 1);
    }

    const internalTenant: HrmTenant = {
      id: 'ten-growth-india',
      name: 'Growth India Technologies (Internal)',
      slug: 'growth-india',
      industry: 'Enterprise IT & Workforce Operations',
      plan: 'ENTERPRISE_PRO',
      employeeCount: internalEmployees.filter((e) => e.status === 'ACTIVE').length,
      contactEmail: 'hr@growthindia.in',
      timezone: 'Asia/Kolkata (IST)',
      currency: 'INR (₹)',
      workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      locations: Array.from(new Set(internalEmployees.map((e) => e.location).filter(Boolean) as string[])).length > 0
        ? Array.from(new Set(internalEmployees.map((e) => e.location).filter(Boolean) as string[]))
        : ['Headquarters'],
      holidays: [
        { name: 'Republic Day', date: '2026-01-26' },
        { name: 'Independence Day', date: '2026-08-15' },
      ],
      departments: Array.from(internalDeptCounts.entries()).map(([name, count]) => ({
        id: `dept-int-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name,
        code: name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'DEPT',
        manager: 'Department Head',
        employees: count,
      })),
      designations: Array.from(new Set(internalEmployees.map((e) => e.designation).filter(Boolean))).map((title, idx) => ({
        id: `des-int-${idx + 1}`,
        title,
        department: 'Operations',
        level: 'Staff',
      })),
    };

    const persistedCustomOrgs: HrmTenant[] = customOrgsSetting?.value ? JSON.parse(customOrgsSetting.value) : [];

    // Combine internal tenant + real client tenants + persisted custom orgs
    const combined = [internalTenant, ...clientTenants, ...persistedCustomOrgs];

    return NextResponse.json({
      success: true,
      tenants: combined,
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to fetch organizations');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const forbidden = requireAdminAccess(user, 'hrm-organization');
    if (forbidden) return forbidden;

    const body = await req.json();
    if (!body.name || !body.industry) {
      return NextResponse.json({ error: 'Name and Industry are required' }, { status: 400 });
    }

    const newTenant = {
      id: `ten-${Date.now()}`,
      name: body.name,
      slug: body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      industry: body.industry,
      plan: body.plan || 'ENTERPRISE_PRO',
      employeeCount: 0,
      contactEmail: body.contactEmail || `admin@${body.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`,
      timezone: 'Asia/Kolkata (IST)',
      currency: 'INR (₹)',
      workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      locations: body.location ? [body.location] : ['Headquarters'],
      holidays: [
        { name: 'Republic Day', date: '2026-01-26' },
        { name: 'Independence Day', date: '2026-08-15' },
      ],
      departments: [
        { id: `dept-${Date.now()}-1`, name: 'Operations', code: 'OPS', manager: 'Admin', employees: 0 },
      ],
      designations: [
        { id: `des-${Date.now()}-1`, title: 'Managing Director', department: 'Operations', level: 'Executive' },
      ],
    };

    const existing = await prisma.systemSetting.findUnique({ where: { key: 'HRM_CUSTOM_ORGANIZATIONS' } });
    const list: HrmTenant[] = existing?.value ? JSON.parse(existing.value) : [];
    list.push(newTenant);
    await prisma.systemSetting.upsert({
      where: { key: 'HRM_CUSTOM_ORGANIZATIONS' },
      update: { value: JSON.stringify(list), updatedAt: new Date() },
      create: { key: 'HRM_CUSTOM_ORGANIZATIONS', value: JSON.stringify(list), category: 'HRM_ORGANIZATIONS', description: 'Persisted custom HRM tenants' },
    });

    return NextResponse.json({
      success: true,
      tenant: newTenant,
      message: 'New organization created and persisted to database',
    });
  } catch (error) {
    return sanitizeError(error, 'Failed to create organization');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const forbidden = requireClientOrAdmin(user, 'HRM', 'hrm-organization');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const targetClientId = tenantContext?.clientDocId || null;
    const hrmConfig = await getHrmConfiguration(targetClientId);

    let orgMeta: any = {};
    try {
      const rawCfg = (await prisma.$runCommandRaw({
        find: 'HrmConfiguration',
        filter: { _id: { $oid: hrmConfig.id } },
        limit: 1,
      })) as any;
      const doc = rawCfg?.cursor?.firstBatch?.[0];
      if (doc?.orgMeta) {
        orgMeta = typeof doc.orgMeta === 'string' ? JSON.parse(doc.orgMeta) : doc.orgMeta;
      }
    } catch {
      orgMeta = {};
    }

    const body = await req.json();

    if (body.action === 'UPDATE_WORK_DAYS') {
      const workDays: string[] = Array.isArray(body.workDays) ? body.workDays : [];
      const workingDaysPerMonth = Number(body.workingDaysPerMonth) || (workDays.length >= 6 ? 26 : 22);
      if (workDays.length === 0) {
        return NextResponse.json({ error: 'Select at least 1 working day' }, { status: 400 });
      }

      await updateHrmConfiguration(
        { workingDaysPerMonth },
        targetClientId,
        { id: user.id, fullName: user.fullName || 'Client' }
      );

      orgMeta.workDays = workDays;
      await prisma.$runCommandRaw({
        update: 'HrmConfiguration',
        updates: [{ q: { _id: { $oid: hrmConfig.id } }, u: { $set: { orgMeta: JSON.stringify(orgMeta) } } }],
      });

      return NextResponse.json({ success: true, workDays, workingDaysPerMonth });
    }

    if (body.action === 'ADD_DEPARTMENT') {
      const name = String(body.name || '').trim();
      const code = String(body.code || '').trim().toUpperCase();
      const manager = String(body.manager || 'Unassigned').trim();
      if (!name || !code) {
        return NextResponse.json({ error: 'Department Name and Code are required' }, { status: 400 });
      }

      // Ensure DB department exists and link matching employees
      let dbDept = await prisma.department.findFirst({
        where: { OR: [{ name: { equals: name, mode: 'insensitive' } }, { code }] },
      });
      if (!dbDept) {
        dbDept = await prisma.department.create({
          data: { name, code, description: `Managed by ${manager}` },
        });
      }

      // Link any existing employees of this client whose departmentName matches
      await prisma.employee.updateMany({
        where: {
          ...(targetClientId ? { clientId: targetClientId } : {}),
          departmentName: { equals: name, mode: 'insensitive' },
        },
        data: { departmentId: dbDept.id },
      });

      const customDepts: any[] = Array.isArray(orgMeta.customDepartments) ? orgMeta.customDepartments : [];
      if (!customDepts.some((d) => String(d.name).toLowerCase() === name.toLowerCase())) {
        customDepts.push({ id: dbDept.id, name: dbDept.name, code: dbDept.code, manager });
      }
      orgMeta.customDepartments = customDepts;
      orgMeta.deptManagers = { ...(orgMeta.deptManagers || {}), [name.toLowerCase()]: manager };

      await prisma.$runCommandRaw({
        update: 'HrmConfiguration',
        updates: [{ q: { _id: { $oid: hrmConfig.id } }, u: { $set: { orgMeta: JSON.stringify(orgMeta) } } }],
      });

      return NextResponse.json({ success: true, department: { ...dbDept, manager } });
    }

    if (body.action === 'ADD_DESIGNATION') {
      const title = String(body.title || '').trim();
      const department = String(body.department || 'General').trim();
      const level = String(body.level || 'Mid-Level').trim();
      if (!title) {
        return NextResponse.json({ error: 'Designation title is required' }, { status: 400 });
      }

      const customDesigs: any[] = Array.isArray(orgMeta.customDesignations) ? orgMeta.customDesignations : [];
      const newDesig = { id: `des-${Date.now()}`, title, department, level };
      if (!customDesigs.some((d) => String(d.title).toLowerCase() === title.toLowerCase())) {
        customDesigs.push(newDesig);
      }
      orgMeta.customDesignations = customDesigs;

      await prisma.$runCommandRaw({
        update: 'HrmConfiguration',
        updates: [{ q: { _id: { $oid: hrmConfig.id } }, u: { $set: { orgMeta: JSON.stringify(orgMeta) } } }],
      });

      return NextResponse.json({ success: true, designation: newDesig });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
