import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { HttpError } from "../shared/meeting.types";
import { checkMeetingLock } from "../shared/meeting.guards";

/**
 * Cross-meeting recent minutes overview
 */
export async function getRecentMinutesOverview(req: AuthedRequest) {
  const where: any = {};
  if (req.user) {
    await ensureUserPermissions(req);
    const canAll =
      req.userPermissions?.includes("ADMIN_OVERRIDE") ||
      req.userPermissions?.includes("minutes:view:all");
    const canDept = req.userPermissions?.includes("minutes:view:dept");
    if (!canAll) {
      if (canDept && req.user.departmentId) {
        where.meeting = { departmentId: req.user.departmentId };
      } else {
        where.OR = [
          { recordedById: req.user.userId },
          { meeting: { OR: [{ organizerId: req.user.userId }, { participants: { some: { userId: req.user.userId } } }] } },
        ];
      }
    }
  }

  return prisma.meetingMinutes.findMany({
    where,
    include: {
      recordedBy: { select: { id: true, name: true } },
      meeting: {
        select: {
          id: true,
          title: true,
          code: true,
          date: true,
          department: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

/**
 * Create meeting minutes
 */
export async function createMinute(meetingId: string, content: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to record minutes for this meeting outside your ownership scope.");
  }

  return prisma.meetingMinutes.create({
    data: {
      content,
      meetingId,
      recordedById: req.user!.userId,
    },
    include: { recordedBy: { select: { id: true, name: true } } },
  });
}

/**
 * Upsert meeting minutes summary
 */
export async function upsertMinutesSummary(meetingId: string, content: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to update minutes summary for this meeting outside your ownership scope.");
  }

  const minutesInclude = {
    recordedBy: { select: { id: true, name: true } },
    attendee: { select: { id: true, name: true, avatarColor: true, jobTitle: true, department: { select: { id: true, name: true } } } },
  };

  const existing = await (prisma as any).meetingMinutes.findFirst({
    where: {
      meetingId,
      OR: [{ type: "SUMMARY" }, { attendeeId: null }],
    },
  });

  if (existing) {
    const updated = await (prisma as any).meetingMinutes.update({
      where: { id: existing.id },
      data: { content, type: "SUMMARY" },
      include: minutesInclude,
    });
    return { minute: updated, isCreated: false };
  }

  const created = await (prisma as any).meetingMinutes.create({
    data: {
      meetingId,
      type: "SUMMARY",
      content,
      recordedById: req.user!.userId,
    },
    include: minutesInclude,
  });
  return { minute: created, isCreated: true };
}

/**
 * Upsert attendee minutes
 */
export async function upsertAttendeeMinutes(
  meetingId: string,
  userId: string,
  content: string,
  attendeeName: string | undefined,
  req: AuthedRequest
) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  const isOwnAttendee = req.user?.userId === userId;
  const canManageMeeting = checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  });
  if (!isOwnAttendee && !canManageMeeting) {
    throw new HttpError(403, "You do not have permission to edit attendee minutes for this participant outside your ownership scope.");
  }

  const minutesInclude = {
    recordedBy: { select: { id: true, name: true } },
    attendee: { select: { id: true, name: true, avatarColor: true, jobTitle: true, department: { select: { id: true, name: true } } } },
  };

  const existing = await (prisma as any).meetingMinutes.findFirst({
    where: { meetingId, attendeeId: userId, type: "ATTENDEE" },
  });

  if (existing) {
    const updated = await (prisma as any).meetingMinutes.update({
      where: { id: existing.id },
      data: { content, attendeeName },
      include: minutesInclude,
    });
    return { minute: updated, isCreated: false };
  }

  try {
    const created = await (prisma as any).meetingMinutes.create({
      data: {
        meetingId,
        type: "ATTENDEE",
        attendeeId: userId,
        attendeeName,
        content,
        recordedById: req.user!.userId,
      },
      include: minutesInclude,
    });
    return { minute: created, isCreated: true };
  } catch (err: any) {
    if (err.code === "P2002") {
      const race = await (prisma as any).meetingMinutes.findFirst({
        where: { meetingId, attendeeId: userId },
      });
      if (race) {
        const updated = await (prisma as any).meetingMinutes.update({
          where: { id: race.id },
          data: { content },
          include: minutesInclude,
        });
        return { minute: updated, isCreated: false };
      }
    }
    throw err;
  }
}

/**
 * Clear attendee minutes
 */
export async function clearAttendeeMinutes(meetingId: string, userId: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  const isOwnAttendee = req.user?.userId === userId;
  const canManageMeeting = checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  });
  if (!isOwnAttendee && !canManageMeeting) {
    throw new HttpError(403, "You do not have permission to clear attendee minutes for this participant outside your ownership scope.");
  }

  const existing = await (prisma as any).meetingMinutes.findFirst({
    where: { meetingId, attendeeId: userId, type: "ATTENDEE" },
  });
  if (!existing) throw new HttpError(404, "Attendee minutes not found.");

  await prisma.meetingMinutes.delete({ where: { id: existing.id } });
}

/**
 * Update minute by minuteId and meetingId
 */
export async function updateMinute(minuteId: string, meetingId: string, content: string, req: AuthedRequest) {
  const existing = await prisma.meetingMinutes.findFirst({
    where: { id: minuteId, meetingId },
    include: { meeting: { select: { id: true, status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Minutes not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.recordedById || existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to edit these minutes outside your ownership scope.");
  }

  return prisma.meetingMinutes.update({
    where: { id: existing.id },
    data: { content },
    include: { recordedBy: { select: { id: true, name: true } } },
  });
}

/**
 * Update minute globally by minuteId
 */
export async function updateMinuteGlobal(minuteId: string, content: string, req: AuthedRequest) {
  const existing = await prisma.meetingMinutes.findUnique({
    where: { id: minuteId },
    include: { meeting: { select: { id: true, status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Minutes not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.recordedById || existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to edit these minutes outside your ownership scope.");
  }

  return prisma.meetingMinutes.update({
    where: { id: existing.id },
    data: { content },
    include: { recordedBy: { select: { id: true, name: true } } },
  });
}

/**
 * Delete minute by minuteId and meetingId
 */
export async function deleteMinute(minuteId: string, meetingId: string, req: AuthedRequest) {
  const existing = await prisma.meetingMinutes.findFirst({
    where: { id: minuteId, meetingId },
    include: { meeting: { select: { id: true, status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Minutes not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "minutes", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.recordedById || existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to delete these minutes outside your ownership scope.");
  }

  await prisma.meetingMinutes.delete({ where: { id: existing.id } });
}

