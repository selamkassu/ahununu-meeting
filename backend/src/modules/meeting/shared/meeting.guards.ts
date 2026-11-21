import fs from "fs";
import path from "path";
import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { isLockedMeetingStatus } from "../../../utils/enums";
import { ensureUserPermissions } from "../../../utils/ownership";

/**
 * Check if a meeting is locked for editing.
 * APPROVED meetings are strictly read-only for all users unless unlocked with ADMIN_OVERRIDE.
 */
export function checkMeetingLock(meeting: { status: string }, _req: AuthedRequest): string | null {
  if (isLockedMeetingStatus(meeting.status)) {
    return `Meeting is locked (${meeting.status.replace("_", " ")}). It must be unlocked first by an administrator with ADMIN_OVERRIDE permission providing a reason before any changes can be made.`;
  }
  return null;
}

/**
 * Check if user is authorized to approve the meeting.
 * Strictly requires the "meetings:approve" permission (or system administrator ADMIN_OVERRIDE).
 */
export async function canApproveMeeting(req: AuthedRequest): Promise<boolean> {
  if (!req.user) return false;
  await ensureUserPermissions(req);
  if (req.userPermissions?.includes("ADMIN_OVERRIDE")) return true;

  return req.userPermissions?.includes("meetings:approve") || false;
}

/**
 * Check attendance eligibility based on meeting lifecycle:
 * Attendance should be taken after the meeting is in progress until the meeting is approved (completed).
 * Attendance should NOT be taken before the meeting even started.
 */
export function checkAttendanceEligibility(meeting: { status: string }): { allowed: boolean; error?: string } {
  if (meeting.status === "SCHEDULED" || meeting.status === "DRAFT") {
    return {
      allowed: false,
      error: "Attendance cannot be taken before the meeting has started. The meeting must be in progress.",
    };
  }

  if (meeting.status === "APPROVED" || meeting.status === "COMPLETED") {
    return {
      allowed: false,
      error: "Attendance cannot be modified once the meeting is approved or completed.",
    };
  }

    if (meeting.status === "CANCELLED" || meeting.status === "POSTPONED") {
      return {
        allowed: false,
        error: `Attendance cannot be taken for a ${meeting.status.toLowerCase()} meeting.`,
      };
    }

    // Progression statuses allowed: IN_PROGRESS, PENDING_SIGNATURES, READY_FOR_APPROVAL
    return { allowed: true };
  }

  /**
   * Check if a meeting has reached its conclusion
   */
  export function hasMeetingEnded(meeting: { date: Date | string; endTime: string; status: string }): boolean {
    if (meeting.status === "CANCELLED" || meeting.status === "POSTPONED") return false;

    if (
      [
        "IN_PROGRESS",
        "PENDING_SIGNATURES",
        "READY_FOR_APPROVAL",
        "APPROVED",
        "COMPLETED",
      ].includes(meeting.status)
    ) {
      return true;
    }

    const dateObj = typeof meeting.date === "string" ? new Date(meeting.date) : meeting.date;
    const meetingDateStr = dateObj.toISOString().split("T")[0];
    const [endHours, endMinutes] = (meeting.endTime || "00:00").split(":").map(Number);
    const [year, month, day] = meetingDateStr.split("-").map(Number);

    const utcEnd = Date.UTC(year, month - 1, day, endHours || 0, endMinutes || 0, 0);
    const eatEnd = utcEnd - 3 * 60 * 60 * 1000;

    return Date.now() >= Math.min(utcEnd, eatEnd);
  }

  /**
   * Check if a user is authorized to manage/finalize attendance for a meeting
   */
  export async function canUserManageAttendance(meeting: { organizerId: string }, req: AuthedRequest): Promise<boolean> {
    if (!req.user) return false;
    await ensureUserPermissions(req);
    if (req.userPermissions?.includes("ADMIN_OVERRIDE")) return true;
    if (meeting.organizerId === req.user.userId) return true;

    return (
      req.userPermissions?.includes("meetings:manage_participants") ||
      req.userPermissions?.includes("meetings:edit:all") ||
      req.userPermissions?.includes("meetings:edit:dept") ||
      false
    );
  }

  /**
   * Check if user has permission to edit attendance after it has been finalized.
   */
  export async function canEditFinalizedAttendance(
    meeting: { organizerId: string; status: string },
    req: AuthedRequest
  ): Promise<boolean> {
    if (!isLockedMeetingStatus(meeting.status)) {
      return canUserManageAttendance(meeting, req);
    }
    return req.userPermissions?.includes("ADMIN_OVERRIDE") ?? false;
  }

  /**
   * Validate that at least one of Meeting Summary, Decisions, or Action Items has content
   */
  export async function validateMeetingApprovalPrerequisites(meetingId: string): Promise<{
    valid: boolean;
    error?: string;
  }> {
    const [minutes, decisionsCount, actionItemsCount] = await Promise.all([
      (prisma as any).meetingMinutes.findMany({
        where: { meetingId },
        select: { content: true },
      }),
      prisma.decision.count({ where: { meetingId } }),
      prisma.actionItem.count({ where: { meetingId } }),
    ]);

    const stripHtml = (html: string) =>
      (html || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

    const hasSummary = minutes.some((m: any) => stripHtml(m.content).length > 0);
    const hasDecisions = decisionsCount > 0;
    const hasActionItems = actionItemsCount > 0;
    const valid = hasSummary || hasDecisions || hasActionItems;

    return {
      valid,
      error: valid
        ? undefined
        : "Please complete at least one of the following: Meeting Summary, Action Items, or Decisions before submitting for approval.",
    };
  }

  /**
   * Helper to resolve stored files safely across potential upload directories
   */
  const uploadDir = path.join(process.cwd(), "uploads");
  export function resolveFilePath(storedName: string): string {
    const candidates = [
      path.join(__dirname, "../../../uploads", storedName),
      path.join(process.cwd(), "uploads", storedName),
      path.join(process.cwd(), "backend", "uploads", storedName),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return path.join(uploadDir, storedName);
  }