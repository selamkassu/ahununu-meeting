import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { getNextCode } from "../../../utils/codes";
import { HttpError } from "../shared/meeting.types";
import { checkMeetingLock } from "../shared/meeting.guards";

/**
 * Cross-meeting all decisions overview
 */
export async function getAllDecisionsOverview(query: any, req: AuthedRequest) {
  const { status } = query;
  const where: any = {};
  if (typeof status === "string" && status) where.status = status;

  if (req.user) {
    await ensureUserPermissions(req);
    const canAll =
      req.userPermissions?.includes("ADMIN_OVERRIDE") ||
      req.userPermissions?.includes("decisions:view:all");
    const canDept = req.userPermissions?.includes("decisions:view:dept");
    if (!canAll) {
      if (canDept && req.user.departmentId) {
        where.meeting = { departmentId: req.user.departmentId };
      } else {
        where.meeting = {
          OR: [
            { organizerId: req.user.userId },
            { participants: { some: { userId: req.user.userId } } },
          ],
        };
      }
    }
  }

  return prisma.decision.findMany({
    where,
    include: {
      meeting: {
        select: {
          id: true,
          title: true,
          code: true,
          date: true,
          status: true,
          departmentId: true,
          organizerId: true,
          department: { select: { id: true, name: true } },
        },
      },
      actionItems: { select: { id: true, status: true } },
    },
    orderBy: { decisionDate: "desc" },
    take: 100,
  });
}

/**
 * Create decision
 */
export async function createDecision(meetingId: string, data: { title: string; description?: string }, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (
    !checkOwnershipAccess(req, "decisions", "create", {
      departmentId: meeting.departmentId,
      ownerId: meeting.organizerId,
    }) &&
    !checkOwnershipAccess(req, "meetings", "edit", {
      departmentId: meeting.departmentId,
      ownerId: meeting.organizerId,
    })
  ) {
    throw new HttpError(403, "You do not have permission to record decisions for this meeting outside your ownership scope.");
  }

  const decisionCode = await getNextCode("DEC");
  return prisma.decision.create({
    data: {
      ...data,
      code: decisionCode,
      meetingId,
    },
  });
}

/**
 * Update decision by decisionId
 */
export async function updateDecision(decisionId: string, data: any, req: AuthedRequest) {
  const existing = await prisma.decision.findUnique({
    where: { id: decisionId },
    include: { meeting: { select: { status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Decision not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "decisions", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to edit this decision outside your ownership scope.");
  }

  return prisma.decision.update({
    where: { id: decisionId },
    data,
  });
}

/**
 * Update decision by decisionId and meetingId
 */
export async function updateDecisionWithMeeting(meetingId: string, decisionId: string, data: any, req: AuthedRequest) {
  const existing = await prisma.decision.findFirst({
    where: { id: decisionId, meetingId },
    include: { meeting: { select: { status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Decision not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "decisions", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to edit this decision outside your ownership scope.");
  }

  return prisma.decision.update({
    where: { id: existing.id },
    data,
  });
}

/**
 * Delete decision by decisionId
 */
export async function deleteDecision(decisionId: string, req: AuthedRequest) {
  const existing = await prisma.decision.findUnique({
    where: { id: decisionId },
    include: { meeting: { select: { id: true, status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Decision not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "decisions", "delete", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to delete this decision outside your ownership scope.");
  }

  await prisma.actionItem.updateMany({
    where: { decisionId: existing.id },
    data: { decisionId: null },
  });

  await prisma.decision.delete({ where: { id: existing.id } });
}

/**
 * Delete decision by decisionId and meetingId
 */
export async function deleteDecisionWithMeeting(meetingId: string, decisionId: string, req: AuthedRequest) {
  const existing = await prisma.decision.findFirst({
    where: { id: decisionId, meetingId },
    include: { meeting: { select: { id: true, status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Decision not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "decisions", "delete", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to delete this decision outside your ownership scope.");
  }

  await prisma.actionItem.updateMany({
    where: { decisionId: existing.id },
    data: { decisionId: null },
  });

  await prisma.decision.delete({ where: { id: existing.id } });
}

