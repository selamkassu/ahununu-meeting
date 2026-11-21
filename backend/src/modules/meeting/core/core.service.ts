import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { isLockedMeetingStatus } from "../../../utils/enums";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { getNextCode } from "../../../utils/codes";
import {
  sendMeetingInvitationEmail,
  sendMeetingCancellationEmail,
  sendMeetingPostponedEmail,
} from "../../../utils/email";
import { logAuditEvent } from "../../../utils/audit";
import { HttpError, parseTimeString } from "../shared/meeting.types";
import { detailInclude, workflowInclude } from "../shared/meeting.includes";
import { checkMeetingLock, validateMeetingApprovalPrerequisites } from "../shared/meeting.guards";

/**
 * Dispatch in-app MEETING_SIGN_REQUEST notifications to all required signers
 */
async function createSignatureRequestNotifications(
  meetingId: string,
  meetingTitle: string,
  organizerId: string | null,
  participantUserIds: string[],
  signedUserIds: Set<string>
): Promise<number> {
  try {
    const requiredSignerIds = new Set<string>();
    for (const uid of participantUserIds) {
      if (uid && typeof uid === "string") requiredSignerIds.add(uid);
    }
    if (organizerId && typeof organizerId === "string") {
      requiredSignerIds.add(organizerId);
    }

    const pendingSignerIds = Array.from(requiredSignerIds).filter(
      (uid) => !signedUserIds.has(uid)
    );

    if (pendingSignerIds.length === 0) return 0;

    await prisma.notification.deleteMany({
      where: {
        meetingId,
        type: "MEETING_SIGN_REQUEST",
        userId: { in: pendingSignerIds },
        isRead: false,
      },
    }).catch(() => { });

    const notifData = pendingSignerIds.map((userId) => ({
      userId,
      meetingId,
      type: "MEETING_SIGN_REQUEST",
      title: "Signature Requested",
      message: `Your digital signature is required for the meeting: "${meetingTitle}".`,
      link: `/meetings/${meetingId}?tab=minutes`,
      isRead: false,
    }));

    const result = await prisma.notification.createMany({
      data: notifData,
    });

    return result.count;
  } catch (err) {
    console.error("[SignatureRequest Notifications] Error creating notifications:", err);
    return 0;
  }
}

/**
 * List meetings with filtering and 3-tier ownership checks
 */
export async function listMeetings(query: any, req: AuthedRequest) {
  const { status, departmentId, priority, from, to, q, mine } = query;
  const conditions: any[] = [];

  if (typeof status === "string" && status) {
    if (status === "FORCE_APPROVED") {
      conditions.push({ forceApproved: true });
    } else {
      conditions.push({ status });
    }
  }
  if (typeof departmentId === "string" && departmentId) {
    conditions.push({ departmentId });
  }
  if (typeof priority === "string" && priority) {
    conditions.push({ priority });
  }

  if (from || to) {
    const dateCond: any = {};
    if (typeof from === "string" && from) dateCond.gte = new Date(from);
    if (typeof to === "string" && to) dateCond.lte = new Date(to);
    conditions.push({ date: dateCond });
  }

  if (mine === "true" && req.user) {
    conditions.push({
      OR: [
        { organizerId: req.user.userId },
        { participants: { some: { userId: req.user.userId } } },
      ],
    });
  }

  // 3-Tier Ownership Enforcement for Viewing Meetings
  if (req.user) {
    await ensureUserPermissions(req);
    const canViewAll =
      req.userPermissions?.includes("ADMIN_OVERRIDE") ||
      req.userPermissions?.includes("meetings:view:all");
    const canViewDept = req.userPermissions?.includes("meetings:view:dept");

    if (!canViewAll) {
      if (canViewDept && req.user.departmentId && mine !== "true") {
        for (let i = conditions.length - 1; i >= 0; i--) {
          if (conditions[i].departmentId) {
            conditions.splice(i, 1);
          }
        }
        conditions.push({
          OR: [
            { departmentId: req.user.departmentId },
            { organizerId: req.user.userId },
            { participants: { some: { userId: req.user.userId } } },
          ],
        });
      } else {
        conditions.push({
          OR: [
            { organizerId: req.user.userId },
            { participants: { some: { userId: req.user.userId } } },
          ],
        });
      }
    }
  }

  // Search across: title, description, code, participants, organizer, approvedBy, bypassReason
  if (typeof q === "string" && q.trim()) {
    const searchTerm = q.trim();
    const searchConditions: any[] = [
      { title: { contains: searchTerm, mode: "insensitive" } },
      { description: { contains: searchTerm, mode: "insensitive" } },
      { code: { contains: searchTerm, mode: "insensitive" } },
      {
        participants: {
          some: {
            user: {
              name: { contains: searchTerm, mode: "insensitive" },
            },
          },
        },
      },
      {
        organizer: {
          name: { contains: searchTerm, mode: "insensitive" },
        },
      },
      {
        approvedBy: {
          name: { contains: searchTerm, mode: "insensitive" },
        },
      },
      { bypassReason: { contains: searchTerm, mode: "insensitive" } },
    ];
    if (searchTerm.toLowerCase().includes("force")) {
      searchConditions.push({ forceApproved: true });
    }
    conditions.push({
      OR: searchConditions,
    });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};

  return prisma.meeting.findMany({
    where,
    include: {
      organizer: { select: { id: true, name: true, avatarColor: true } },
      approvedBy: { select: { id: true, name: true, avatarColor: true } },
      department: { select: { id: true, name: true } },
      participants: {
        select: {
          status: true,
          rejectionReason: true,
          user: { select: { id: true, name: true, avatarColor: true } },
        },
      },
      _count: {
        select: { participants: true, actionItems: true, agendaItems: true },
      },
    },
    orderBy: [{ date: "desc" }, { startTime: "desc" }],
  });
}

/**
 * Create a new meeting
 */
export async function createMeeting(data: any, req: AuthedRequest) {
  if (!data.participantIds || data.participantIds.length === 0) {
    throw new HttpError(400, "Please select at least one participant to schedule the meeting.");
  }

  const startParsed = parseTimeString(data.startTime);
  const endParsed = parseTimeString(data.endTime);
  if (!startParsed || !endParsed) {
    throw new HttpError(400, "Invalid time format. Please provide valid start and end times in HH:mm format.");
  }

  if (endParsed.totalMinutes <= startParsed.totalMinutes) {
    throw new HttpError(400, "Meeting end time must be strictly after the start time.");
  }

  if (endParsed.totalMinutes - startParsed.totalMinutes < 5) {
    throw new HttpError(400, "Meeting duration must be at least 5 minutes.");
  }

  const dateParts = data.date.slice(0, 10).split("-").map(Number);
  if (dateParts.length !== 3 || dateParts.some(isNaN)) {
    throw new HttpError(400, "Invalid date format. Expected YYYY-MM-DD.");
  }
  const [year, month, day] = dateParts;

  const scheduledStart = new Date(year, month - 1, day, startParsed.hours, startParsed.minutes, 0, 0);
  const nowWithGrace = new Date(Date.now() - 5 * 60 * 1000);

  if (scheduledStart.getTime() < nowWithGrace.getTime()) {
    throw new HttpError(400, "Cannot schedule a meeting in the past. Please select a future date and time.");
  }

  const meetingCode = await getNextCode("MTG");

  const meeting = await prisma.meeting.create({
    data: {
      code: meetingCode,
      title: data.title,
      description: data.description,
      date: new Date(data.date),
      startTime: data.startTime,
      endTime: data.endTime,
      location: data.location,
      onlineLink: data.onlineLink,
      priority: data.priority,
      departmentId: data.departmentId,
      organizerId: req.user!.userId,
      participants: {
        create: data.participantIds.map((userId: string) => ({ userId })),
      },
      agendaItems: {
        create: (data.agendaItems || []).map((a: any, idx: number) => ({
          order: idx,
          title: a.title,
          description: a.description?.trim() || null,
          presenter: a.presenter?.trim() || null,
          durationMin: a.durationMin ?? 15,
        })),
      },
    },
    include: detailInclude,
  });

  // Notify invited participants in-app
  if (data.participantIds.length) {
    await prisma.notification.createMany({
      data: data.participantIds.map((userId: string) => ({
        userId,
        type: "MEETING_INVITE",
        title: "New meeting invitation",
        message: `You've been invited to "${meeting.title}" (${meeting.code}) on ${new Date(meeting.date).toDateString()}.`,
        link: `/meetings/${meeting.id}`,
      })),
    });
  }

  // Send invitation emails strictly to invited attendees
  (async () => {
    try {
      const organizer = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { id: true, name: true, email: true },
      });
      const meetingDateStr = new Date(meeting.date).toLocaleDateString("en-US", {
        weekday: "long", year: "numeric", month: "long", day: "numeric",
      });

      const invitedIds = data.participantIds || [];
      if (invitedIds.length > 0) {
        const invitedUsers = await prisma.user.findMany({
          where: { id: { in: invitedIds } },
          select: { id: true, name: true, email: true },
        });

        const emailPromises = invitedUsers.map(async (u) => {
          if (!u.email) return;
          try {
            await sendMeetingInvitationEmail({
              toEmail: u.email,
              toName: u.name || "Participant",
              organizerName: organizer?.name || "Organizer",
              meetingTitle: meeting.title,
              meetingDate: meetingDateStr,
              startTime: meeting.startTime,
              endTime: meeting.endTime,
              location: meeting.location || undefined,
              onlineLink: meeting.onlineLink || undefined,
              description: meeting.description || undefined,
              meetingId: meeting.id,
            });
          } catch (partErr: any) {
            console.error(`[Meeting Create] Error sending invitation to ${u.email}:`, partErr?.message || partErr);
          }
        });

        await Promise.allSettled(emailPromises);
      }
    } catch (err: any) {
      console.error("[Meeting Create] Email invitation dispatch failed:", err?.message || err);
    }
  })();

  return meeting;
}

/**
 * Get meeting detail by ID
 */
export async function getMeetingById(id: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id },
    include: detailInclude,
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "view", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
    participantIds: meeting.participants.map((p) => p.userId),
  })) {
    throw new HttpError(403, "You do not have permission to view this meeting outside your ownership scope.");
  }

  return meeting;
}

/**
 * Update meeting
 */
export async function updateMeeting(id: string, data: any, req: AuthedRequest) {
  const existing = await prisma.meeting.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      organizerId: true,
      approvedById: true,
      departmentId: true,
      date: true,
      startTime: true,
      endTime: true,
      signaturesRequestedAt: true,
      title: true,
      code: true,
    },
  });
  if (!existing) throw new HttpError(404, "Meeting not found.");

  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: existing.departmentId,
    ownerId: existing.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to edit meetings outside your ownership scope.");
  }

  await ensureUserPermissions(req);
  const hasAdminOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");

  if (isLockedMeetingStatus(existing.status)) {
    throw new HttpError(
      403,
      `Meeting is locked (${existing.status.replace("_", " ")}). It must be unlocked first by an administrator with ADMIN_OVERRIDE permission providing a reason before any edits can be made.`
    );
  }

  const existingDateStr = (existing.date instanceof Date ? existing.date.toISOString() : String(existing.date)).slice(0, 10);
  const isEditingMeetingDetails =
    data.title !== undefined ||
    data.date !== undefined ||
    data.startTime !== undefined ||
    data.endTime !== undefined ||
    data.description !== undefined ||
    data.location !== undefined ||
    data.onlineLink !== undefined ||
    data.priority !== undefined ||
    data.participantIds !== undefined;

  if (isEditingMeetingDetails) {
    const [origYear, origMonth, origDay] = existingDateStr.split("-").map(Number);
    const [origStartH, origStartM] = (existing.startTime || "00:00").split(":").map(Number);
    const scheduledStart = new Date(origYear, origMonth - 1, origDay, origStartH || 0, origStartM || 0, 0, 0);

    const hasStarted = existing.status !== "SCHEDULED" || Date.now() >= scheduledStart.getTime();
    if (hasStarted && !hasAdminOverride) {
      throw new HttpError(
        400,
        "Editing meeting details (title, date/time, participants) is only permitted before the meeting starts. This meeting is in progress or its scheduled start time has passed."
      );
    }
  }

  if (data.startTime || data.endTime) {
    const checkStartTime = data.startTime || existing.startTime;
    const checkEndTime = data.endTime || existing.endTime;
    const sParsed = parseTimeString(checkStartTime);
    const eParsed = parseTimeString(checkEndTime);
    if (!sParsed || !eParsed) {
      throw new HttpError(400, "Invalid time format. Please provide time as HH:mm.");
    }
    if (eParsed.totalMinutes <= sParsed.totalMinutes) {
      throw new HttpError(400, "Meeting end time must be strictly after the start time.");
    }
    if (eParsed.totalMinutes - sParsed.totalMinutes < 5) {
      throw new HttpError(400, "Meeting duration must be at least 5 minutes.");
    }
  }

  if (data.date || data.startTime) {
    const checkDateStr = data.date ? data.date.slice(0, 10) : existingDateStr;
    const checkStartTime = data.startTime || existing.startTime;
    const [newYear, newMonth, newDay] = checkDateStr.split("-").map(Number);
    const sParsed = parseTimeString(checkStartTime);
    if (sParsed) {
      const newScheduledStart = new Date(newYear, newMonth - 1, newDay, sParsed.hours, sParsed.minutes, 0, 0);
      const nowWithGrace = new Date(Date.now() - 5 * 60 * 1000);
      if (newScheduledStart.getTime() < nowWithGrace.getTime()) {
        throw new HttpError(400, "Cannot reschedule a meeting to the past. Please select a future date and time.");
      }
    }
  }

  const { date, status, participantIds, ...rest } = data;
  const dataToUpdate: any = { ...rest };
  if (date) {
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      throw new HttpError(400, "Invalid date format.");
    }
    dataToUpdate.date = parsedDate;
  }

  if (status !== undefined) {
    if (status === "APPROVED") {
      throw new HttpError(
        400,
        "Meetings cannot be set to APPROVED via status update. Approval must be performed using the 'Approve Meeting' workflow with digital certification."
      );
    }

    if (
      (status === "READY_FOR_APPROVAL" || status === "PENDING_SIGNATURES") &&
      existing.status !== status
    ) {
      const prereqCheck = await validateMeetingApprovalPrerequisites(id);
      if (!prereqCheck.valid) {
        throw new HttpError(400, prereqCheck.error!);
      }
    }

    if (status === "COMPLETED" && existing.status !== "COMPLETED") {
      const [minutes, decisionsCount, actionItemsCount] = await Promise.all([
        (prisma as any).meetingMinutes.findMany({
          where: { meetingId: id },
          select: { content: true },
        }),
        prisma.decision.count({ where: { meetingId: id } }),
        prisma.actionItem.count({ where: { meetingId: id } }),
      ]);

      const stripHtml = (html: string) =>
        (html || "")
          .replace(/<[^>]*>/g, "")
          .replace(/&nbsp;/g, " ")
          .trim();

      const hasSummary = minutes.some((m: any) => stripHtml(m.content).length > 0);
      const hasDecisions = decisionsCount > 0;
      const hasActionItems = actionItemsCount > 0;

      if (!hasSummary && !hasDecisions && !hasActionItems) {
        throw new HttpError(
          400,
          "To complete the meeting, at least one of the three sections (Meeting Summary, Decision, or Action Item) must contain content. Completing the meeting is blocked only if all three are empty at the same time."
        );
      }
    }

    if (status === "PENDING_SIGNATURES") {
      dataToUpdate.signaturesRequestedAt = new Date();
    }
    dataToUpdate.status = status;
  }

  if (participantIds !== undefined) {
    const currentParticipants = await prisma.meetingParticipant.findMany({
      where: { meetingId: id },
      select: { id: true, userId: true },
    });
    const currentParticipantUserIds = new Set(currentParticipants.map((p) => p.userId));
    const newParticipantUserIds = new Set(participantIds as string[]);

    const userIdsToRemove = currentParticipants
      .filter((p) => !newParticipantUserIds.has(p.userId))
      .map((p) => p.userId);
    const userIdsToAdd = (participantIds as string[]).filter((uid) => !currentParticipantUserIds.has(uid));

    if (userIdsToRemove.length > 0) {
      await prisma.meetingParticipant.deleteMany({
        where: {
          meetingId: id,
          userId: { in: userIdsToRemove },
        },
      });
    }

    if (userIdsToAdd.length > 0) {
      await prisma.meetingParticipant.createMany({
        data: userIdsToAdd.map((userId) => ({
          meetingId: id,
          userId,
        })),
      });

      await prisma.notification.createMany({
        data: userIdsToAdd.map((userId) => ({
          userId,
          type: "MEETING_INVITE",
          title: "New meeting invitation",
          message: `You've been invited to "${dataToUpdate.title || existing.title}" (${existing.code}) on ${new Date(dataToUpdate.date || existing.date).toDateString()}.`,
          link: `/meetings/${existing.id}`,
        })),
      }).catch(() => { });

      prisma.user.findMany({
        where: { id: { in: userIdsToAdd } },
        select: { id: true, name: true, email: true },
      }).then(async (addedUsers) => {
        const meetingDateStrForEmail = new Date(dataToUpdate.date || existing.date).toLocaleDateString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        });

        const organizer = await prisma.user.findUnique({
          where: { id: existing.organizerId },
          select: { name: true },
        });

        for (const u of addedUsers) {
          if (u.email && u.email.includes("@")) {
            sendMeetingInvitationEmail({
              toEmail: u.email,
              toName: u.name || "Participant",
              organizerName: organizer?.name || "Organizer",
              meetingTitle: dataToUpdate.title || existing.title,
              meetingDate: meetingDateStrForEmail,
              startTime: dataToUpdate.startTime || existing.startTime,
              endTime: dataToUpdate.endTime || existing.endTime,
              location: dataToUpdate.location !== undefined ? dataToUpdate.location : undefined,
              onlineLink: dataToUpdate.onlineLink !== undefined ? dataToUpdate.onlineLink : undefined,
              description: dataToUpdate.description !== undefined ? dataToUpdate.description : undefined,
              meetingId: existing.id,
            }).catch((err) => console.error("[Meeting Update] Email error:", err));
          }
        }
      }).catch(() => { });
    }
  }

  const meeting = await prisma.meeting.update({
    where: { id },
    data: dataToUpdate,
    include: detailInclude,
  });

  logAuditEvent({
    level: "INFO",
    action: "MEETING_UPDATED",
    resource: "meeting",
    resourceId: meeting.id,
    actorId: req.user!.userId,
    details: {
      title: meeting.title,
      code: meeting.code,
      status: meeting.status,
      updatedFields: Object.keys(dataToUpdate),
    },
  });

  if (existing.status !== "CANCELLED" && status === "CANCELLED") {
    try {
      const userIdsToNotify = new Set<string>();
      if (meeting.participants && Array.isArray(meeting.participants)) {
        for (const p of meeting.participants) {
          if (p.userId) userIdsToNotify.add(p.userId);
        }
      }
      if (meeting.organizerId) {
        userIdsToNotify.add(meeting.organizerId);
      }
      if (meeting.actionItems && Array.isArray(meeting.actionItems)) {
        for (const a of meeting.actionItems) {
          if (a.assignedToId) userIdsToNotify.add(a.assignedToId);
          if ((a as any).assignees && Array.isArray((a as any).assignees)) {
            for (const asg of (a as any).assignees) {
              if (asg.userId) userIdsToNotify.add(asg.userId);
            }
          }
        }
      }

      const meetingDate = new Date(meeting.date).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const timeRange =
        meeting.startTime && meeting.endTime
          ? ` from ${meeting.startTime} to ${meeting.endTime}`
          : "";

      const notifications = Array.from(userIdsToNotify).map((userId) => ({
        userId,
        meetingId: meeting.id,
        type: "MEETING_CANCELLED",
        title: "Meeting Cancelled",
        message: `The meeting "${meeting.title}" (${meeting.code}) scheduled for ${meetingDate}${timeRange} has been cancelled.`,
        link: `/meetings/${meeting.id}`,
        isRead: false,
      }));

      if (notifications.length > 0) {
        await prisma.notification.createMany({ data: notifications });
      }
    } catch (notifErr) {
      console.error("Failed to generate cancellation notifications:", notifErr);
    }

    const cancelledByUser = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { name: true, email: true },
    });
    const allRecipientIds = new Set<string>();
    if (meeting.organizerId) allRecipientIds.add(meeting.organizerId);
    if (meeting.participants && Array.isArray(meeting.participants)) {
      for (const p of meeting.participants) {
        if (p.userId) allRecipientIds.add(p.userId);
      }
    }
    const cancelRecipients = await prisma.user.findMany({
      where: { id: { in: Array.from(allRecipientIds) } },
      select: { name: true, email: true },
    });
    const cancelDateStr = new Date(meeting.date).toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
    });

    sendMeetingCancellationEmail({
      recipients: cancelRecipients
        .filter((u) => !!u.email)
        .map((u) => ({ email: u.email!, name: u.name || "" })),
      meetingTitle: meeting.title,
      meetingDate: cancelDateStr,
      startTime: meeting.startTime,
      endTime: meeting.endTime,
      cancelledByName: cancelledByUser?.name || "Administrator",
      meetingId: meeting.id,
    }).catch((err) => console.error("[Meeting Cancel] Email error:", err));
  }

  if (existing.status !== "POSTPONED" && status === "POSTPONED") {
    try {
      const userIdsToNotify = new Set<string>();
      if (meeting.participants && Array.isArray(meeting.participants)) {
        for (const p of meeting.participants) {
          if (p.userId) userIdsToNotify.add(p.userId);
        }
      }
      if (meeting.organizerId) {
        userIdsToNotify.add(meeting.organizerId);
      }

      const meetingDate = new Date(meeting.date).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const timeRange =
        meeting.startTime && meeting.endTime
          ? ` from ${meeting.startTime} to ${meeting.endTime}`
          : "";

      const reasonSuffix = meeting.postponementReason ? ` Reason: ${meeting.postponementReason}` : "";

      const notifications = Array.from(userIdsToNotify).map((userId) => ({
        userId,
        meetingId: meeting.id,
        type: "MEETING_POSTPONED",
        title: "Meeting Postponed",
        message: `The meeting "${meeting.title}" (${meeting.code}) scheduled for ${meetingDate}${timeRange} has been postponed.${reasonSuffix}`,
        link: `/meetings/${meeting.id}`,
        isRead: false,
      }));

      if (notifications.length > 0) {
        await prisma.notification.createMany({ data: notifications });
      }
    } catch (notifErr) {
      console.error("Failed to generate postponement notifications:", notifErr);
    }

    try {
      const postponedByUser = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { name: true, email: true },
      });
      const allRecipientIds = new Set<string>();
      if (meeting.organizerId) allRecipientIds.add(meeting.organizerId);
      if (meeting.participants && Array.isArray(meeting.participants)) {
        for (const p of meeting.participants) {
          if (p.userId) allRecipientIds.add(p.userId);
        }
      }
      const postponeRecipients = await prisma.user.findMany({
        where: { id: { in: Array.from(allRecipientIds) } },
        select: { name: true, email: true },
      });
      const postponeDateStr = new Date(meeting.date).toLocaleDateString("en-US", {
        weekday: "long", year: "numeric", month: "long", day: "numeric",
      });

      sendMeetingPostponedEmail({
        recipients: postponeRecipients
          .filter((u) => !!u.email)
          .map((u) => ({ email: u.email!, name: u.name || "" })),
        meetingTitle: meeting.title,
        meetingDate: postponeDateStr,
        startTime: meeting.startTime,
        endTime: meeting.endTime,
        location: meeting.location,
        onlineLink: meeting.onlineLink,
        postponementReason: meeting.postponementReason,
        postponedByName: postponedByUser?.name || "Meeting Organizer",
        meetingId: meeting.id,
      }).catch((err) => console.error("[Meeting Postpone] Email error:", err));
    } catch (emailErr) {
      console.error("Failed to initiate postponement emails:", emailErr);
    }
  }

  if (status === "PENDING_SIGNATURES") {
    try {
      const signedUserIds = new Set<string>((meeting.participantSignatures || []).map((s: any) => s.userId as string));
      const participantUserIds = (meeting.participants || []).map((p: any) => p.userId);

      await createSignatureRequestNotifications(
        meeting.id,
        meeting.title,
        meeting.organizerId,
        participantUserIds,
        signedUserIds
      );
    } catch (notifErr) {
      console.error("Failed to generate signature request notifications on status update:", notifErr);
    }
  }

  return meeting;
}

/**
 * Delete meeting
 */
export async function deleteMeeting(id: string, req: AuthedRequest) {
  const existing = await prisma.meeting.findUnique({
    where: { id },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!existing) throw new HttpError(404, "Meeting not found.");

  if (!checkOwnershipAccess(req, "meetings", "delete", {
    departmentId: existing.departmentId,
    ownerId: existing.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to delete meetings outside your ownership scope.");
  }

  const lockError = checkMeetingLock(existing, req);
  if (lockError) throw new HttpError(403, lockError);

  await prisma.meeting.delete({ where: { id } });
}

/**
 * Complete meeting
 */
export async function completeMeeting(id: string, req: AuthedRequest) {
  const existing = await prisma.meeting.findUnique({
    where: { id },
    select: { id: true, status: true, organizerId: true, departmentId: true },
  });
  if (!existing) throw new HttpError(404, "Meeting not found.");

  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: existing.departmentId,
    ownerId: existing.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to complete this meeting.");
  }

  await ensureUserPermissions(req);
  const hasAdminOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");

  if (existing.status === "APPROVED" && !hasAdminOverride) {
    throw new HttpError(
      403,
      "Meeting is approved and strictly read-only. Modifications require ADMIN_OVERRIDE permission."
    );
  }

  const wasLocked = isLockedMeetingStatus(existing.status);
  if (wasLocked && existing.status !== "APPROVED" && !hasAdminOverride) {
    throw new HttpError(
      403,
      `Meeting is locked (${existing.status.replace("_", " ")}). Modifications require ADMIN_OVERRIDE permission.`
    );
  }

  const [minutes, decisionsCount, actionItemsCount] = await Promise.all([
    (prisma as any).meetingMinutes.findMany({
      where: { meetingId: id },
      select: { content: true },
    }),
    prisma.decision.count({ where: { meetingId: id } }),
    prisma.actionItem.count({ where: { meetingId: id } }),
  ]);

  const stripHtml = (html: string) =>
    (html || "")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .trim();

  const hasSummary = minutes.some((m: any) => stripHtml(m.content).length > 0);
  const hasDecisions = decisionsCount > 0;
  const hasActionItems = actionItemsCount > 0;

  if (!hasSummary && !hasDecisions && !hasActionItems) {
    throw new HttpError(
      400,
      "To complete the meeting, at least one of the three sections (Meeting Summary, Decision, or Action Item) must contain content. Completing the meeting is blocked only if all three are empty at the same time."
    );
  }

  return (prisma.meeting as any).update({
    where: { id },
    data: { status: "COMPLETED" },
    include: workflowInclude,
  });
}

