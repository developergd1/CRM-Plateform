import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma, isValidObjectId } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminOrHR } from '@/lib/rbac';
import { logAuditEvent } from '@/lib/audit';
import { generateClientId } from '@/lib/id-generator';
import { SAAS_PLANS } from '@/lib/services/subscription-service';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const searchParams = req.nextUrl.searchParams;
    const search = searchParams.get('search')?.toLowerCase().trim() || '';
    const status = searchParams.get('status') || '';
    const industry = searchParams.get('industry') || '';

    const where: any = {};

    // Role-based scoping: If user is CLIENT, only return their own client profile
    if (user.role === 'CLIENT') {
      const orConditions: any[] = [{ userId: user.id }];
      if (user.clientId) {
        orConditions.push({ clientId: user.clientId });
        if (isValidObjectId(user.clientId)) {
          orConditions.push({ id: user.clientId });
        }
      }
      if (user.parentClientId) {
        orConditions.push({ clientId: user.parentClientId });
        if (isValidObjectId(user.parentClientId)) {
          orConditions.push({ id: user.parentClientId });
        }
      }
      where.OR = orConditions;
    } else if (user.role === 'EMPLOYEE') {
      const currentEmp = await prisma.employee.findFirst({
        where: {
          OR: [
            { userId: user.id },
            ...(user.employeeId ? [{ employeeId: user.employeeId }] : []),
          ],
        },
      });
      if (currentEmp) {
        where.OR = [
          ...(currentEmp.clientId ? [{ id: currentEmp.clientId }] : []),
          { assignedEmployeeId: currentEmp.id },
          { createdById: currentEmp.id },
        ];
      } else {
        return NextResponse.json({ error: 'Forbidden: Employee profile is not linked.' }, { status: 403 });
      }
    } else {
      if (status) where.status = status;
      if (industry) where.industry = industry;

      if (search) {
        where.OR = [
          { clientId: { contains: search } },
          { companyName: { contains: search } },
          { contactPerson: { contains: search } },
          { mobile: { contains: search } },
          { email: { contains: search } },
          { industry: { contains: search } },
          { address: { contains: search } },
        ];
      }
    }

    const clients = await prisma.client.findMany({
      where,
      include: {
        user: {
          select: {
            email: true,
            isActive: true,
            isSuspended: true,
          },
        },
        _count: {
          select: {
            employees: true,
          },
        },
      },
      orderBy: { clientId: 'asc' },
    });

    const mapped = clients.map((c) => {
      let gstNumber = c.gst || '';
      let panNumber = '';
      let aadharNumber = '';
      let companyType = c.companyType || 'Private Limited';
      let remarks = c.remarks || '';
      let rawModules = Array.isArray(c.assignedModules) && c.assignedModules.length > 0 ? c.assignedModules : ['CMS'];
      let maxEmployees: number | null = null;
      try {
        if (c.tags && c.tags.startsWith('{')) {
          const parsed = JSON.parse(c.tags);
          if (!gstNumber) gstNumber = parsed.gstNumber || '';
          panNumber = parsed.panNumber || '';
          aadharNumber = parsed.aadharNumber || '';
          if (parsed.companyType) companyType = parsed.companyType;
          if (parsed.remarks) remarks = parsed.remarks;
          if ((!c.assignedModules || c.assignedModules.length === 0) && Array.isArray(parsed.assignedModules)) {
            rawModules = parsed.assignedModules;
          }
          if (parsed.maxEmployees !== undefined && parsed.maxEmployees !== null && Number(parsed.maxEmployees) > 0) {
            maxEmployees = Number(parsed.maxEmployees);
          }
        }
      } catch (e) {}

      // Strictly allow only CMS and HRM, mapping legacy EMS -> CMS and filtering out any others
      const cleanModules = Array.from(
        new Set(
          rawModules
            .map((m: string) => (m.toUpperCase() === 'EMS' ? 'CMS' : m.toUpperCase()))
            .filter((m: string) => ['CMS', 'HRM'].includes(m))
        )
      );
      const assignedModules = cleanModules.length > 0 ? cleanModules : ['CMS'];

      const planKey = (c.subscriptionPlan || 'STANDARD').toUpperCase();
      const defaultMax = (SAAS_PLANS[planKey] || SAAS_PLANS.STANDARD).maxEmployees;
      const effectiveLimit = maxEmployees ?? defaultMax;

      return {
        ...c,
        gstNumber,
        panNumber,
        aadharNumber,
        companyType,
        remarks,
        assignedModules,
        maxEmployees: effectiveLimit,
        customMaxEmployees: maxEmployees,
      };
    });

    return NextResponse.json({ success: true, clients: mapped });
  } catch (error: any) {
    console.error('Error fetching clients:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isAdminOrHR(user.role)) {
      return NextResponse.json({ error: 'Permission denied. Only Administrators can create clients.' }, { status: 403 });
    }

    const data = await req.json();
    const {
      companyName,
      contactPerson,
      mobile,
      email,
      gst,
      gstNumber,
      panNumber,
      aadharNumber,
      address,
      temporaryAddress,
      permanentAddress,
      industry = 'IT & Software Services',
      companyType = 'Private Limited',
      remarks,
      status = 'ACTIVE',
      assignedModules = ['CMS'],
      subscriptionPlan = 'STANDARD',
      maxEmployees,
      canBlockEmployees = false,
      canDeleteEmployees = false,
      customPassword,
      password,
    } = data;

    const finalAddress = address || (temporaryAddress && permanentAddress
      ? (temporaryAddress === permanentAddress ? temporaryAddress : `Temporary: ${temporaryAddress}\nPermanent: ${permanentAddress}`)
      : (temporaryAddress || permanentAddress || null));

    const finalGst = (gst || gstNumber || '').trim().toUpperCase();

    if (!companyName || !contactPerson || !mobile) {
      return NextResponse.json(
        { error: 'Company Name, Contact Person, and Mobile Number are required.' },
        { status: 400 }
      );
    }

    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (cleanMobile.length < 10) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Mobile Number.' },
        { status: 400 }
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json(
        { error: 'Please enter a valid Official Email address.' },
        { status: 400 }
      );
    }

    if (finalGst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(finalGst)) {
      return NextResponse.json(
        { error: 'Invalid GSTIN format (expected 15-character GST number, e.g. 27AAAAA0000A1Z5).' },
        { status: 400 }
      );
    }

    // Duplicate detection: reject if company name, phone, or email already registered
    const duplicateClient = await prisma.client.findFirst({
      where: {
        OR: [
          { companyName: { equals: companyName.trim(), mode: 'insensitive' as const } },
          ...(cleanMobile.length >= 10 ? [{ mobile: { contains: cleanMobile } }] : []),
          ...(email ? [{ email: { equals: email.toLowerCase().trim(), mode: 'insensitive' as const } }] : []),
        ],
      },
    });

    if (duplicateClient) {
      return NextResponse.json(
        {
          error: `Client organization already exists (${duplicateClient.clientId}: ${duplicateClient.companyName}). Duplicate registration rejected.`,
          code: 'DUPLICATE_CLIENT',
          existingClientId: duplicateClient.clientId,
        },
        { status: 409 }
      );
    }

    // Generate automatic sequential unique Client ID: CLI-00001, CLI-00002...
    const clientId = await generateClientId(companyName);

    // Target email
    const numPart = clientId.replace(/\D/g, '');
    const clientEmail = email
      ? email.toLowerCase().trim()
      : `client.${numPart}@growthindia.in`;

    // Auto-generate client password
    const generatedPassword = customPassword || password || `Client#${Math.floor(1000 + Math.random() * 9000)}`;
    const hashedPassword = await bcrypt.hash(generatedPassword, 10);

    // Get or create CLIENT role
    let clientRole = await prisma.role.findUnique({
      where: { name: 'CLIENT' },
    });
    if (!clientRole) {
      clientRole = await prisma.role.create({
        data: {
          name: 'CLIENT',
          displayName: 'Client Account',
          description: 'Corporate client portal',
          isSystem: true,
        },
      });
    }

    // Create User record for the client safely (track createdUserId for rollback if client.create fails)
    const existingUser = await prisma.user.findUnique({ where: { email: clientEmail } });
    let clientUser = existingUser;
    let createdUserId: string | null = null;
    if (existingUser) {
      // Check if existing user is already linked to another client
      const linkedClient = await prisma.client.findUnique({ where: { userId: existingUser.id } });
      if (linkedClient) {
        // Generate dedicated unique user for this new client
        const uniqueSuffix = `${numPart}.${Date.now().toString().slice(-4)}`;
        const fallbackEmail = `client.${uniqueSuffix}@growthindia.in`;
        clientUser = await prisma.user.create({
          data: {
            email: fallbackEmail,
            passwordHash: hashedPassword,
            roleId: clientRole.id,
            isActive: true,
            isSuspended: false,
          },
        });
        createdUserId = clientUser.id;
      }
    } else {
      clientUser = await prisma.user.create({
        data: {
          email: clientEmail,
          passwordHash: hashedPassword,
          roleId: clientRole.id,
          isActive: true,
          isSuspended: false,
        },
      });
      createdUserId = clientUser.id;
    }

    let safeUserId: string | null = null;
    if (clientUser) {
      const isTaken = await prisma.client.findUnique({ where: { userId: clientUser.id } });
      if (!isTaken) {
        safeUserId = clientUser.id;
      }
    }

    const cleanModules = Array.from(
      new Set(
        (Array.isArray(assignedModules) && assignedModules.length > 0 ? assignedModules : ['CMS'])
          .map((m: string) => (m.toUpperCase() === 'EMS' ? 'CMS' : m.toUpperCase()))
          .filter((m: string) => ['CMS', 'HRM'].includes(m))
      )
    );
    const finalModules = cleanModules.length > 0 ? cleanModules : ['CMS'];

    let newClient;
    try {
      newClient = await prisma.client.create({
        data: {
          clientId,
          userId: safeUserId,
          companyName: companyName.trim(),
          contactPerson: contactPerson.trim(),
          mobile: mobile.trim(),
          email: clientEmail,
          address: finalAddress ? finalAddress.trim() : null,
          industry: industry ? industry.trim() : null,
          companyType: companyType ? companyType.trim() : 'Private Limited',
          gst: finalGst || null,
          remarks: remarks ? remarks.trim() : null,
          status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          assignedModules: finalModules,
          subscriptionPlan: subscriptionPlan || 'STANDARD',
          subscriptionStatus: 'ACTIVE',
          canBlockEmployees: !!canBlockEmployees,
          canDeleteEmployees: !!canDeleteEmployees,
          dateAdded: new Date(),
          createdById: user.employeeProfileId || null,
          tags: JSON.stringify({
            gstNumber: finalGst,
            panNumber: panNumber ? panNumber.trim().toUpperCase() : '',
            aadharNumber: aadharNumber ? aadharNumber.trim() : '',
            companyType,
            remarks,
            assignedModules: finalModules,
            maxEmployees: maxEmployees !== undefined && maxEmployees !== null && maxEmployees !== '' ? Number(maxEmployees) : undefined,
          }),
          // Backwards compatibility sync
          name: contactPerson.trim(),
          phone: mobile.trim(),
          company: companyName.trim(),
          location: permanentAddress ? permanentAddress.trim() : (finalAddress ? finalAddress.trim() : null),
          stage: 'NEW',
        },
        include: {
          user: {
            select: { id: true, email: true, isActive: true, isSuspended: true },
          },
        },
      });
    } catch (clientErr) {
      if (createdUserId) {
        await prisma.user.delete({ where: { id: createdUserId } }).catch(() => {});
      }
      throw clientErr;
    }

    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    await logAuditEvent({
      actorUserId: user.id,
      actorEmployeeId: user.employeeId || 'ADMIN',
      action: 'CREATE_CLIENT',
      entityType: 'CLIENT',
      entityId: newClient.clientId,
      newData: {
        clientId: newClient.clientId,
        companyName: newClient.companyName,
        contactPerson: newClient.contactPerson,
        mobile: newClient.mobile,
        email: clientEmail,
      },
      ipAddress: ip,
      status: 'SUCCESS',
    });

    return NextResponse.json({
      success: true,
      client: newClient,
      credentials: {
        clientId: newClient.clientId,
        email: clientEmail,
        password: generatedPassword,
      },
      message: `Client ${newClient.clientId} created successfully!`,
    }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating client:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
