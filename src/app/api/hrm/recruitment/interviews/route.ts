import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { requireClientOrAdmin, sanitizeError } from '@/lib/api-guard';
import { getTenantContext } from '@/lib/tenant';
import { prisma } from '@/lib/prisma';
import { scheduleInterview, submitInterviewEvaluation } from '@/services/hrm/recruitment.service';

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

    if (body.type === 'EVALUATION') {
      if (!body.interviewId) {
        return NextResponse.json({ error: 'Missing interviewId' }, { status: 400 });
      }
      if (tenantContext?.clientDocId) {
        const iv = await prisma.interview.findUnique({
          where: { id: body.interviewId },
          include: { candidate: { include: { opening: { include: { requisition: { select: { requestedById: true } } } } } } },
        });
        if (!iv || iv.candidate?.opening?.requisition?.requestedById !== user.id) {
          return NextResponse.json({ error: 'Forbidden: Interview does not belong to your organization' }, { status: 403 });
        }
      }

      const evaluation = await submitInterviewEvaluation(
        {
          interviewId: body.interviewId,
          interviewerId: user.id,
          interviewerName: user.fullName || 'Interviewer',
          technicalRating: Number(body.technicalRating) || 3,
          communicationRating: Number(body.communicationRating) || 3,
          culturalFitRating: Number(body.culturalFitRating) || 3,
          overallRating: Number(body.overallRating) || 3,
          feedback: body.feedback || 'Good assessment',
          recommendation: body.recommendation || 'HIRE',
        } as any,
        {
          id: user.id,
          fullName: user.fullName || 'Interviewer',
        }
      );

      return NextResponse.json({ success: true, evaluation });
    }

    // Default: Schedule Interview
    if (!body.candidateId || !body.roundName || !body.scheduledTime) {
      return NextResponse.json({ error: 'Missing candidateId, roundName, or scheduledTime' }, { status: 400 });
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

    const interview = await scheduleInterview(
      {
        candidateId: body.candidateId,
        interviewerId: body.interviewerId || user.id,
        roundNumber: Number(body.roundNumber) || 1,
        roundName: body.roundName,
        scheduledTime: body.scheduledTime,
        durationMinutes: Number(body.durationMinutes) || 45,
        meetingLink: body.meetingLink,
        notes: body.notes,
      } as any,
      {
        id: user.id,
        fullName: user.fullName || 'Recruiter',
      }
    );

    return NextResponse.json({ success: true, interview });
  } catch (error) {
    return sanitizeError(error, 'Failed to process interview request');
  }
}
