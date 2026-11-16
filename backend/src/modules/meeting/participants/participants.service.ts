import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { sendMeetingInvitationEmail } from "../../../utils/email";
import { logAuditEvent } from "../../../utils/audit";
import { HttpError } from "../shared/meeting.types";
import { detailInclude, workflowInclude } from "../shared/meeting.includes";
import {
  checkMeetingLock,
  checkAttendanceEligibility,
  canUserManageAttendance,
  canEditFinalizedAttendance,
} from "../shared/meeting.guards";

/**
 * Add participants to a meeting
 */
export async function addParticipants(id: string, userIds: string[], req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      title: true,
      date: true,
      startTime: true,
      endTime: true,
      location: true,
      onlineLink: true,
      description: true,
      departmentId: true,
      organizerId: true,
      organizer: { select: { id: true, name: true, email: true } },
    },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to manage participants for this meeting outside your ownership scope.");
  }

  await prisma.meetingParticipant.createMany({
    data: userIds.map((userId) => ({
      meetingId: id,
      userId,
    })),
    skipDuplicates: true,
  });

  const meetingDate = new Date(meeting.date).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const organizerDisplayName = meeting.organizer?.name || "Organizer";
  const notificationData = userIds.map((userId) => ({
    userId,
    meetingId: meeting.id,
    type: "MEETING_INVITATION",
    title: "New Meeting Invitation",
    message: `You have been invited to: "${meeting.title}" on ${meetingDate} from ${meeting.startTime} to ${meeting.endTime}. Organized by ${organizerDisplayName}.`,
    link: `/meetings/${meeting.id}`,
    isRead: false,
  }));

  if (notificationData.length > 0) {
    await prisma.notification.createMany({
      data: notificationData,
      skipDuplicates: false,
    });
  }

  const newUsers = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, email: true },
  });
  const meetingDateStrForEmail = new Date(meeting.date).toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  (async () => {
    const emailPromises = newUsers.map(async (u) => {
      if (!u.email) return;
      try {
        await sendMeetingInvitationEmail({
          toEmail: u.email,
          toName: u.name || "Participant",
          organizerName: meeting.organizer?.name || "Organizer",
          meetingTitle: meeting.title,
          meetingDate: meetingDateStrForEmail,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          location: meeting.location || undefined,
          onlineLink: meeting.onlineLink || undefined,
          description: meeting.description || undefined,
          meetingId: meeting.id,
        });
      } catch (err: any) {
        console.error(`[Add Participant] Error sending invitation email to ${u.email}:`, err?.message || err);
      }
    });

    await Promise.allSettled(emailPromises);
  })();

  return prisma.meeting.findUnique({
    where: { id },
    include: detailInclude,
  });
}

/**
 * Remove participant from a meeting
 */
export async function removeParticipant(id: string, participantId: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to manage participants for this meeting outside your ownership scope.");
  }

  const participant = await prisma.meetingParticipant.findFirst({
    where: {
      meetingId: id,
      OR: [
        { id: participantId },
        { userId: participantId },
      ],
    },
  });

  if (!participant) {
    throw new HttpError(404, "Participant not found in this meeting.");
  }

  await prisma.meetingParticipant.delete({
    where: { id: participant.id },
  });

  return prisma.meeting.findUnique({
    where: { id },
    include: detailInclude,
  });
}

/**
 * Respond to invitation (participant themselves)
 */
export async function respondToInvitation(
  meetingId: string,
  body: { status: string; rejectionReason?: string | null },
  req: AuthedRequest
) {
  if (!req.user) throw new HttpError(401, "Not authenticated");

  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, title: true, organizerId: true, status: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found");

  const participant = await prisma.meetingParticipant.findUnique({
    where: {
      meetingId_userId: {
        meetingId,
        userId: req.user.userId,
      },
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarColor: true, role: true },
      },
    },
  });
  if (!participant) {
    throw new HttpError(403, "You are not an invited participant for this meeting.");
  }

  const normalizedStatus =
    body.status === "DECLINED" || body.status === "REJECTED"
      ? "REJECTED"
      : body.status;

  const reason =
    normalizedStatus === "REJECTED"
      ? body.rejectionReason?.trim() || "Due to scheduling conflict"
      : null;

  await prisma.meetingParticipant.update({
    where: { id: participant.id },
    data: {
      status: normalizedStatus,
      rejectionReason: reason,
      respondedAt: new Date(),
    },
  });

  if (meeting.organizerId && meeting.organizerId !== req.user.userId) {
    const isRejected = normalizedStatus === "REJECTED";
    await prisma.notification.create({
      data: {
        userId: meeting.organizerId,
        meetingId: meeting.id,
        type: "MEETING_UPDATED",
        title: isRejected ? "Participant Rejected Invitation" : "Participant Accepted Invitation",
        message: isRejected
          ? `${participant.user.name} rejected the invitation to "${meeting.title}": '${reason}'`
          : `${participant.user.name} accepted the invitation to "${meeting.title}".`,
        link: `/meetings/${meeting.id}`,
      },
    });
  }

  logAuditEvent({
    level: "INFO",
    action: "PARTICIPANT_INVITATION_RESPONSE",
    actorId: req.user.userId,
    actorEmail: participant.user.email,
    resource: "MeetingParticipant",
    resourceId: participant.id,
    details: {
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      status: normalizedStatus,
      rejectionReason: reason,
    },
  });

  return prisma.meeting.findUnique({
    where: { id: meetingId },
    include: detailInclude,
  });
}

/**
 * Update participant invitation status (organizer / admin / self)
 */
export async function updateParticipantInvitation(
  meetingId: string,
  participantId: string,
  body: { status: string; rejectionReason?: string | null },
  req: AuthedRequest
) {
  if (!req.user) throw new HttpError(401, "Not authenticated");

  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, title: true, organizerId: true, departmentId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found");

  await ensureUserPermissions(req);
  const isOrganizer = meeting.organizerId === req.user.userId;
  const hasAdminOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");
  const canManage =
    isOrganizer ||
    hasAdminOverride ||
    req.userPermissions?.includes("meetings:manage_participants") ||
    req.userPermissions?.includes("meetings:edit:all");

  const participant = await prisma.meetingParticipant.findFirst({
    where: {
      meetingId,
      OR: [{ id: participantId }, { userId: participantId }],
    },
    include: {
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });
  if (!participant) throw new HttpError(404, "Participant not found in this meeting.");

  const isSelf = participant.userId === req.user.userId;
  if (!canManage && !isSelf) {
    throw new HttpError(403, "You are not authorized to update this participant's invitation status.");
  }

  const normalizedStatus =
    body.status === "DECLINED" || body.status === "REJECTED"
      ? "REJECTED"
      : body.status;

  const reason =
    normalizedStatus === "REJECTED"
      ? body.rejectionReason?.trim() || "Due to scheduling conflict"
      : null;

  await prisma.meetingParticipant.update({
    where: { id: participant.id },
    data: {
      status: normalizedStatus,
      rejectionReason: reason,
      respondedAt: new Date(),
    },
  });

  logAuditEvent({
    level: "INFO",
    action: "ADMIN_UPDATE_INVITATION_STATUS",
    actorId: req.user.userId,
    resource: "MeetingParticipant",
    resourceId: participant.id,
    details: {
      meetingId: meeting.id,
      participantUserId: participant.userId,
      newStatus: normalizedStatus,
      reason,
    },
  });

  return prisma.meeting.findUnique({
    where: { id: meetingId },
    include: detailInclude,
  });
}

/**
 * Update attendance for a participant
 */
export async function updateParticipantAttendance(
  meetingId: string,
  participantId: string,
  participated: boolean,
  req: AuthedRequest
) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      status: true,
      date: true,
      endTime: true,
      organizerId: true,
      attendanceFinalized: true,
    },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const authorized = await canUserManageAttendance(meeting, req);
  if (!authorized) {
    throw new HttpError(403, "You are not authorized to update participant attendance.");
  }

  const eligibility = checkAttendanceEligibility(meeting);
  if (!eligibility.allowed) {
    throw new HttpError(400, eligibility.error!);
  }

  const canEditFinal = await canEditFinalizedAttendance(meeting, req);
  if (meeting.attendanceFinalized && !canEditFinal) {
    throw new HttpError(403, "Attendance has already been finalized. Editing requires authorized permission.");
  }

  const participant = await prisma.meetingParticipant.findFirst({
    where: {
      meetingId,
      OR: [
        { id: participantId },
        { userId: participantId },
      ],
    },
  });

  if (!participant) {
    throw new HttpError(404, "Participant not found.");
  }

  return prisma.meetingParticipant.update({
    where: { id: participant.id },
    data: { participated },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarColor: true,
          role: true,
        },
      },
    },
  });
}

/**
 * Finalize attendance
 */
export async function finalizeAttendance(
  meetingId: string,
  records: Array<{ participantId: string; status: "ATTENDED" | "NOT ATTENDED" }> | undefined,
  req: AuthedRequest
) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    include: {
      participants: {
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      },
    },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const authorized = await canUserManageAttendance(meeting, req);
  if (!authorized) {
    throw new HttpError(403, "You are not authorized to finalize attendance for this meeting.");
  }

  const eligibility = checkAttendanceEligibility(meeting);
  if (!eligibility.allowed) {
    throw new HttpError(400, eligibility.error!);
  }

  const canEditFinal = await canEditFinalizedAttendance(meeting, req);
  if (meeting.attendanceFinalized && !canEditFinal) {
    throw new HttpError(403, "Attendance has already been finalized for this meeting.");
  }

  if (records && records.length > 0) {
    const recordMap = new Map(records.map((r) => [r.participantId, r.status]));
    const missing = meeting.participants.filter(
      (p) => !recordMap.has(p.id) && !recordMap.has(p.userId)
    );
    if (missing.length > 0) {
      throw new HttpError(
        400,
        `Please confirm attendance status for all participants (${missing.length} missing).`
      );
    }

    await Promise.all(
      records.map((r) => {
        const isAttended = r.status === "ATTENDED";
        return prisma.meetingParticipant.updateMany({
          where: {
            meetingId,
            OR: [{ id: r.participantId }, { userId: r.participantId }],
          },
          data: {
            participated: isAttended,
          },
        });
      })
    );
  }

  return (prisma.meeting as any).update({
    where: { id: meetingId },
    data: {
      attendanceFinalized: true,
      attendanceFinalizedAt: new Date(),
    },
    include: {
      ...workflowInclude,
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarColor: true,
              role: true,
              jobTitle: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });
}

/**
 * Reopen attendance
 */
export async function reopenAttendance(meetingId: string, req: AuthedRequest) {
  if (!req.user) throw new HttpError(401, "Not authenticated");

  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, organizerId: true, departmentId: true, attendanceFinalized: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  const authorized = await canUserManageAttendance(meeting, req);
  if (!authorized) {
    throw new HttpError(403, "You are not authorized to reopen attendance for this meeting.");
  }

  const eligibility = checkAttendanceEligibility(meeting);
  if (!eligibility.allowed) {
    throw new HttpError(400, eligibility.error!);
  }

  const updated = await (prisma.meeting as any).update({
    where: { id: meetingId },
    data: {
      attendanceFinalized: false,
      attendanceFinalizedAt: null,
    },
    include: {
      ...workflowInclude,
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarColor: true,
              role: true,
              jobTitle: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  logAuditEvent({
    level: "INFO",
    action: "REOPEN_ATTENDANCE",
    actorId: req.user.userId,
    resource: "Meeting",
    resourceId: meeting.id,
    details: { meetingId: meeting.id },
  });

  return updated;
}

