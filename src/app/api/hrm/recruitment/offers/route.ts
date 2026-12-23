import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { createJobOffer, updateOfferStatus } from '@/services/hrm/recruitment.service';

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const forbidden = requireClientOrAdmin(user, 'HRM', 'hrm-recruitment');
    if (forbidden) return forbidden;

    const tenantContext = await getTenantContext(req);
    const body = await req.json();

    if (body.type === 'STATUS_UPDATE') {
      if (!body.offerId || !body.status) {
        return NextResponse.json({ error: 'Missing offerId or status' }, { status: 400 });
      }
      if (tenantContext?.clientDocId) {
        const existingOffer = await prisma.jobOffer.findUnique({
          where: { id: body.offerId },
          include: { candidate: { include: { opening: { include: { requisition: { select: { requestedById: true } } } } } } },
        });
        if (!existingOffer || existingOffer.candidate?.opening?.requisition?.requestedById !== user.id) {
          return NextResponse.json({ error: 'Forbidden: Offer does not belong to your organization' }, { status: 403 });
        }
      }
      const offer = await updateOfferStatus(
        body.offerId,
        body.status,
        {
          id: user.id,
          fullName: user.fullName || 'HR Manager',
        }
      );
      return NextResponse.json({ success: true, offer });
    }

    // Default: Create Offer
    if (!body.candidateId || !body.designation || !body.offeredCtc || !body.joiningDate) {
      return NextResponse.json(
        { error: 'Missing candidateId, designation, offeredCtc, or joiningDate' },
        { status: 400 }
      );
    }
    if (tenantContext?.clientDocId) {
      const cand = await prisma.candidate.findUnique({
        where: { id: body.candidateId },
        include: { opening: { include: { requisition: { select: { requestedById: true } } } } },
      });
      if (!cand || cand.opening?.requisition?.requestedById !== user.id) {
        return NextResponse.json({ error: 'Forbidden: Candidate does not belong to your organization' }, { status: 403 });
      }
    }

    const offer = await createJobOffer(
      {
        candidateId: body.candidateId,
        designation: body.designation,
        departmentId: body.departmentId,
        offeredCtc: Number(body.offeredCtc),
        joiningDate: body.joiningDate,
        expiryDate: body.expiryDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        offerLetterUrl: body.offerLetterUrl,
        notes: body.notes,
      } as any,
      {
        id: user.id,
        fullName: user.fullName || 'HR Manager',
      }
    );

    return NextResponse.json({ success: true, offer });
  } catch (error) {
    return sanitizeError(error, 'Failed to process job offer');
  }
}
