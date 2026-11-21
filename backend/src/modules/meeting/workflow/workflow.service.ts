import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { isLockedMeetingStatus } from "../../../utils/enums";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { logAuditEvent } from "../../../utils/audit";
import { HttpError } from "../shared/meeting.types";
import { workflowInclude } from "../shared/meeting.includes";
import { canApproveMeeting, validateMeetingApprovalPrerequisites } from "../shared/meeting.guards";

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
 * Request signatures (move meeting to PENDING_SIGNATURES phase)
 */
export async function requestSignatures(id: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      organizerId: true,
      departmentId: true,
      title: true,
      participants: { select: { userId: true } },
      participantSignatures: { select: { userId: true } },
    },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  await ensureUserPermissions(req);
  const isOrganizer = meeting.organizerId === req.user!.userId;
  const hasAdminOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");
  const canApprove = req.userPermissions?.includes("meetings:approve");
  const canEdit = checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
    participantIds: meeting.participants.map((p) => p.userId),
  });

  if (!isOrganizer && !hasAdminOverride && !canApprove && !canEdit) {
    throw new HttpError(403, "Only organizers, department managers, or administrators can initiate the signing phase.");
  }

  if (meeting.status === "APPROVED") throw new HttpError(400, "Meeting is already approved.");
  if (meeting.status === "CANCELLED" || meeting.status === "POSTPONED") throw new HttpError(400, `Cannot request signatures for a ${meeting.status.toLowerCase()} meeting.`);

  const prereqCheck = await validateMeetingApprovalPrerequisites(id);
  if (!prereqCheck.valid) {
    throw new HttpError(400, prereqCheck.error!);
  }

  if (meeting.status === "READY_FOR_APPROVAL") {
    return (prisma.meeting as any).findUnique({
      where: { id },
      include: workflowInclude,
    });
  }

  const updated = await (prisma.meeting as any).update({
    where: { id },
    data: { status: "PENDING_SIGNATURES", signaturesRequestedAt: new Date() },
    include: workflowInclude,
  });

  const signedUserIds = new Set<string>((updated.participantSignatures || []).map((s: any) => s.userId as string));
  const participantUserIds = (meeting.participants || []).map((p: any) => p.userId);

  createSignatureRequestNotifications(
    meeting.id,
    meeting.title,
    meeting.organizerId,
    participantUserIds,
    signedUserIds
  ).catch((notifErr) => {
    console.warn("[request-signatures] Notification error:", notifErr);
  });

  return updated;
}

/**
 * Submit participant signature
 */
export async function submitParticipantSignature(
  id: string,
  signature: string,
  userAgent: string | null,
  req: AuthedRequest
) {
  const meeting = await (prisma.meeting as any).findUnique({
    where: { id },
    include: {
      participants: { select: { userId: true } },
      participantSignatures: { select: { userId: true } },
    },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");
  if (meeting.status === "APPROVED") throw new HttpError(400, "Meeting is already approved.");
  if (meeting.status === "CANCELLED" || meeting.status === "POSTPONED") throw new HttpError(400, `Cannot sign a ${meeting.status.toLowerCase()} meeting.`);

  if (meeting.status !== "PENDING_SIGNATURES") {
    if (["SCHEDULED", "IN_PROGRESS", "COMPLETED", "DRAFT"].includes(meeting.status)) {
      await (prisma.meeting as any).update({
        where: { id },
        data: { status: "PENDING_SIGNATURES", signaturesRequestedAt: new Date() },
      });
    } else {
      throw new HttpError(400, "Signatures are not being collected for this meeting right now.");
    }
  }

  const targetUserId = req.user!.userId;
  const isParticipant = meeting.participants.some((p: any) => p.userId === targetUserId);
  await ensureUserPermissions(req);
  const canSignByPermission =
    req.userPermissions?.includes("ADMIN_OVERRIDE") ||
    req.userPermissions?.includes("minutes:sign") ||
    req.userPermissions?.includes("meetings:approve");
  const isOrganizer = meeting.organizerId === targetUserId;

  if (!isParticipant && !isOrganizer && !canSignByPermission) {
    throw new HttpError(403, "Only confirmed attendees or authorized organizers can sign the minutes.");
  }

  const alreadySigned = meeting.participantSignatures.some((s: any) => s.userId === targetUserId);
  if (alreadySigned) throw new HttpError(400, "You have already signed this meeting.");

  if (!signature || typeof signature !== "string" || !signature.trim()) {
    throw new HttpError(400, "A valid digital signature is required.");
  }

  const userRecord = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { name: true, jobTitle: true, role: { select: { name: true } } },
  });
  const signerName = userRecord?.name || "Participant";
  const signerRole = userRecord?.jobTitle || userRecord?.role?.name || undefined;

  await (prisma.participantSignature as any).create({
    data: {
      meetingId: id,
      userId: targetUserId,
      signerName,
      signerRole,
      signatureDataUrl: signature.trim(),
      userAgent,
    },
  });

  const requiredSignerIds = new Set(meeting.participants.map((p: any) => p.userId));
  if (meeting.organizerId) requiredSignerIds.add(meeting.organizerId);
  const totalRequired = requiredSignerIds.size;
  const signedCount = meeting.participantSignatures.length + 1;

  let newStatus = "PENDING_SIGNATURES";
  if (signedCount >= totalRequired && totalRequired > 0) {
    newStatus = "READY_FOR_APPROVAL";
  }

  return (prisma.meeting as any).update({
    where: { id },
    data: { status: newStatus },
    include: workflowInclude,
  });
}

/**
 * Get participant signatures for a meeting
 */
export async function getSignatures(meetingId: string) {
  return (prisma.participantSignature as any).findMany({
    where: { meetingId },
    include: {
      user: { select: { id: true, name: true, avatarColor: true, jobTitle: true } },
    },
    orderBy: { signedAt: "asc" },
  });
}

/**
 * Approve meeting workflow
 */
export async function approveMeeting(
  id: string,
  body: { signature?: string; forceApprove?: boolean; forceReason?: string },
  userAgent: string | null,
  req: AuthedRequest
) {
  const [meeting, userRecord] = await Promise.all([
    (prisma.meeting as any).findUnique({
      where: { id },
      include: {
        participants: { select: { userId: true } },
        participantSignatures: { select: { userId: true } },
      },
    }),
    prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { name: true, jobTitle: true, email: true, role: { select: { name: true } } },
    }),
  ]);

  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const authorized = await canApproveMeeting(req);
  if (!authorized) {
    throw new HttpError(
      403,
      "Access Denied: You do not have permission to approve meetings. This requires the 'Approve Meetings (or Approve Meeting & Minutes)' permission."
    );
  }

  if (meeting.status === "APPROVED") throw new HttpError(400, "Meeting is already approved.");
  if (meeting.status === "CANCELLED" || meeting.status === "POSTPONED") throw new HttpError(400, `Cannot approve a ${meeting.status.toLowerCase()} meeting.`);

  const prereqCheck = await validateMeetingApprovalPrerequisites(id);
  if (!prereqCheck.valid) {
    throw new HttpError(400, prereqCheck.error!);
  }

  const { signature, forceApprove, forceReason } = body || {};
  if (!signature || typeof signature !== "string" || !signature.trim()) {
    throw new HttpError(400, "A valid digital signature is required to approve this meeting and formalize its minutes.");
  }

  const requiredSignerIds = new Set(meeting.participants.map((p: any) => p.userId));
  if (meeting.organizerId) requiredSignerIds.add(meeting.organizerId);
  const signedUserIds = new Set(meeting.participantSignatures.map((s: any) => s.userId));

  const pendingSignerIds = Array.from(requiredSignerIds).filter(
    (uid) => !signedUserIds.has(uid) && uid !== req.user!.userId
  );
  const allSigned = pendingSignerIds.length === 0;

  if (!allSigned && !forceApprove) {
    throw new HttpError(
      400,
      `Some participants have not yet submitted their digital signatures (${pendingSignerIds.length} pending). Please toggle the Force Submit checkbox to confirm admin override.`,
      { requiresForceApprove: true, pendingCount: pendingSignerIds.length }
    );
  }

  const isForceApproved = !allSigned && !!forceApprove;
  if (isForceApproved && (!forceReason || typeof forceReason !== "string" || forceReason.trim().length < 5)) {
    throw new HttpError(
      400,
      "A mandatory, descriptive reason (minimum 5 characters) is strictly required for administrative force approval.",
      { requiresForceApprove: true, pendingCount: pendingSignerIds.length }
    );
  }

  const recordedBypassReason = isForceApproved && forceReason ? forceReason.trim() : null;

  const alreadySignedParticipant = meeting.participantSignatures.some((s: any) => s.userId === req.user!.userId);
  if (!alreadySignedParticipant) {
    await (prisma.participantSignature as any).create({
      data: {
        meetingId: id,
        userId: req.user!.userId,
        signerName: userRecord?.name || "Meeting Approver",
        signerRole: userRecord?.jobTitle || userRecord?.role?.name || "Approver",
        signatureDataUrl: signature.trim(),
        userAgent,
        bypassReason: recordedBypassReason,
      },
    });
  } else {
    await (prisma.participantSignature as any).updateMany({
      where: { meetingId: id, userId: req.user!.userId },
      data: {
        signatureDataUrl: signature.trim(),
        bypassReason: recordedBypassReason,
      },
    });
  }

  const updated = await (prisma.meeting as any).update({
    where: { id },
    data: {
      status: "APPROVED",
      approvedById: req.user!.userId,
      approvedAt: new Date(),
      approvalSignature: signature.trim(),
      forceApproved: isForceApproved,
      bypassReason: recordedBypassReason,
    },
    include: workflowInclude,
  });

  try {
    logAuditEvent({
      level: isForceApproved ? "SECURITY" : "INFO",
      action: isForceApproved ? "MEETING_FORCE_APPROVED" : "MEETING_APPROVED",
      actorId: req.user!.userId,
      actorEmail: userRecord?.email,
      resource: "Meeting",
      resourceId: meeting.id,
      details: {
        forceApproved: isForceApproved,
        bypassReason: recordedBypassReason,
        pendingCount: pendingSignerIds.length,
        approverName: userRecord?.name,
      },
    });
  } catch (auditErr) {
    console.warn("[approveMeeting] Non-fatal audit log error:", auditErr);
  }

  return updated;
}

/**
 * Unlock / Override Meeting Lock (Exclusive to ADMIN_OVERRIDE)
 */
export async function unlockMeeting(
  id: string,
  body: { targetStatus?: string; reason?: string },
  req: AuthedRequest
) {
  await ensureUserPermissions(req);
  const hasAdminOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");
  if (!hasAdminOverride) {
    throw new HttpError(
      403,
      "Access Denied: Only users with the ADMIN_OVERRIDE permission possess the authority to unlock an approved or locked meeting."
    );
  }

  const meeting = await prisma.meeting.findUnique({
    where: { id },
    select: { id: true, status: true, title: true, code: true, organizerId: true, participants: { select: { userId: true } } },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  if (!isLockedMeetingStatus(meeting.status)) {
    throw new HttpError(400, `Meeting is not currently locked (current status is ${meeting.status}).`);
  }

  const { targetStatus = "IN_PROGRESS", reason } = body || {};
  if (!reason || typeof reason !== "string" || !reason.trim()) {
    throw new HttpError(400, "A valid reason is strictly required to unlock this meeting.");
  }

  const validTargetStatus = [
    "IN_PROGRESS",
    "COMPLETED",
    "DRAFT",
    "SCHEDULED",
    "PENDING_SIGNATURES",
  ].includes(targetStatus)
    ? targetStatus
    : "IN_PROGRESS";

  if (validTargetStatus === "COMPLETED") {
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

  if (validTargetStatus === "READY_FOR_APPROVAL" || validTargetStatus === "PENDING_SIGNATURES") {
    const prereqCheck = await validateMeetingApprovalPrerequisites(id);
    if (!prereqCheck.valid) {
      throw new HttpError(400, prereqCheck.error!);
    }
  }

  const recordedReason =
    typeof reason === "string" && reason.trim()
      ? reason.trim()
      : "Administrative override: meeting unlocked for modification";

  const updateData: any = {
    status: validTargetStatus,
    bypassReason: `Unlocked by Administrator: ${recordedReason}`,
  };
  if (validTargetStatus === "PENDING_SIGNATURES") {
    updateData.signaturesRequestedAt = new Date();
  }

  const updated = await (prisma.meeting as any).update({
    where: { id },
    data: updateData,
    include: workflowInclude,
  });

  if (validTargetStatus === "PENDING_SIGNATURES") {
    const signedUserIds = new Set<string>((updated.participantSignatures || []).map((s: any) => s.userId as string));
    const participantUserIds = (meeting.participants || []).map((p: any) => p.userId);

    createSignatureRequestNotifications(
      updated.id,
      updated.title,
      updated.organizerId,
      participantUserIds,
      signedUserIds
    ).catch((notifErr) => {
      console.warn("[unlock] Notification error:", notifErr);
    });
  }

  logAuditEvent({
    level: "SECURITY",
    action: "MEETING_UNLOCKED",
    actorId: req.user!.userId,
    resource: "Meeting",
    resourceId: meeting.id,
    details: {
      targetStatus: validTargetStatus,
      reason: recordedReason,
    },
  });

  return updated;
}

