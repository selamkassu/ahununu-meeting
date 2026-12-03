import type {
  ActionItem,
  DecisionOverviewItem,
  MeetingDetail,
  MeetingListItem,
  MeetingStatus,
  User,
} from "../types";
import { getActionItemAssignees, isLockedMeeting } from "../types";

export function checkPermission(permissions: string[] | Set<string>, permission: string): boolean {
  const set = permissions instanceof Set ? permissions : new Set(permissions);
  if (set.has(permission) || set.has("ADMIN_OVERRIDE")) return true;
  if (!permission.endsWith(":all") && !permission.endsWith(":dept") && !permission.endsWith(":own")) {
    return set.has(`${permission}:all`) || set.has(`${permission}:dept`) || set.has(`${permission}:own`);
  }
  return false;
}

/**
 * Compute local wall-clock timestamp (ms) for a meeting's scheduled date and startTime.
 */
export function getMeetingStartTimestamp(meeting: {
  date: string | Date;
  startTime: string;
}): number | null {
  const dateStr =
    typeof meeting.date === "string"
      ? meeting.date.split("T")[0]
      : new Date(meeting.date).toISOString().split("T")[0];
  const [startH, startM] = (meeting.startTime || "00:00").split(":").map(Number);
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return null;
  const startDateTime = new Date(year, month - 1, day, startH || 0, startM || 0, 0, 0);
  const ts = startDateTime.getTime();
  return Number.isNaN(ts) ? null : ts;
}

export function hasMeetingStarted(
  meeting: {
    date: string | Date;
    startTime: string;
    status?: MeetingStatus | string;
  },
  nowMs: number = Date.now()
): boolean {
  if (meeting.status && meeting.status !== "SCHEDULED") return true;
  const startTs = getMeetingStartTimestamp(meeting);
  if (startTs === null) return false;
  return nowMs >= startTs;
}

/**
 * Determine whether a meeting session has concluded by status or scheduled end time.
 */
export function hasMeetingEnded(meeting: {
  date: string | Date;
  endTime: string;
  status?: MeetingStatus | string;
}): boolean {
  if (meeting.status === "COMPLETED") return true;
  if (meeting.status === "CANCELLED" || meeting.status === "POSTPONED") return false;
  const dateStr =
    typeof meeting.date === "string"
      ? meeting.date.split("T")[0]
      : new Date(meeting.date).toISOString().split("T")[0];
  const [endH, endM] = (meeting.endTime || "00:00").split(":").map(Number);
  const [year, month, day] = dateStr.split("-").map(Number);
  const endDateTime = new Date(year, (month || 1) - 1, day || 1, endH || 0, endM || 0, 0, 0);
  return Date.now() >= endDateTime.getTime();
}

export type MeetingEditBlockReason = "LOCKED" | "STARTED" | "NO_PERMISSION" | null;

export interface MeetingEditAccess {
  canEditDetails: boolean;
  canReschedule: boolean;
  isLocked: boolean;
  hasStarted: boolean;
  blockReason: MeetingEditBlockReason;
}

/**
 * Evaluate whether a user may edit meeting details ("Edit Info") or reschedule
 * a postponed session, enforcing non-ADMIN_OVERRIDE blocking once a meeting has
 * started while respecting backend locks (unlock required before editing).
 */
export function getMeetingEditAccess({
  meeting,
  user,
  hasPerm,
  nowMs = Date.now(),
}: {
  meeting: MeetingListItem | MeetingDetail | null | undefined;
  user: User | null;
  hasPerm: (perm: string) => boolean;
  nowMs?: number;
}): MeetingEditAccess {
  if (!meeting) {
    return {
      canEditDetails: false,
      canReschedule: false,
      isLocked: false,
      hasStarted: false,
      blockReason: "NO_PERMISSION",
    };
  }

  const isLocked = isLockedMeeting(meeting.status);
  const hasStarted = hasMeetingStarted(meeting, nowMs);
  const hasAdminOverride = hasPerm("ADMIN_OVERRIDE");
  const userDeptId = user?.department?.id || user?.departmentId;
  const hasEditScope =
    hasAdminOverride ||
    hasPerm("meetings:edit:all") ||
    (hasPerm("meetings:edit:dept") &&
      Boolean(userDeptId && userDeptId === meeting.department?.id)) ||
    (hasPerm("meetings:edit:own") &&
      Boolean(user?.id && user.id === meeting.organizer?.id));

  const isPostponed = meeting.status === "POSTPONED";
  const canReschedule = isPostponed && !isLocked && hasEditScope;

  if (isLocked) {
    return {
      canEditDetails: false,
      canReschedule: false,
      isLocked: true,
      hasStarted,
      blockReason: "LOCKED",
    };
  }

  if (hasAdminOverride) {
    return {
      canEditDetails: true,
      canReschedule,
      isLocked: false,
      hasStarted,
      blockReason: null,
    };
  }

  if (hasStarted) {
    return {
      canEditDetails: false,
      canReschedule,
      isLocked: false,
      hasStarted: true,
      blockReason: "STARTED",
    };
  }

  return {
    canEditDetails: hasEditScope,
    canReschedule: false,
    isLocked: false,
    hasStarted: false,
    blockReason: hasEditScope ? null : "NO_PERMISSION",
  };
}

export function canEditMeetingRecord(
  meeting: MeetingListItem | MeetingDetail,
  user: User | null,
  hasPerm: (perm: string) => boolean,
  nowMs: number = Date.now()
): boolean {
  return getMeetingEditAccess({ meeting, user, hasPerm, nowMs }).canEditDetails;
}

export function canManageMeetingWorkflow(
  meeting: MeetingListItem | MeetingDetail | null,
  user: User | null,
  hasPerm: (perm: string) => boolean
): boolean {
  if (hasPerm("ADMIN_OVERRIDE")) return true;
  if (!meeting || !user) return false;
  if (hasPerm("meetings:edit:all")) return true;
  const userDeptId = user.department?.id || user.departmentId;
  if (hasPerm("meetings:edit:dept") && userDeptId && userDeptId === meeting.department?.id) {
    return true;
  }
  if (hasPerm("meetings:edit:own") && user.id === meeting.organizer?.id) return true;
  return false;
}

/**
 * Check whether the user can initiate or resend participant digital signature requests,
 * aligned with backend workflow.service.ts requestSignatures authorization.
 */
export function canRequestMeetingSignatures({
  meeting,
  user,
  hasPerm,
}: {
  meeting: MeetingDetail | null;
  user: User | null;
  hasPerm: (perm: string) => boolean;
}): boolean {
  if (!meeting) return false;
  if (
    !["SCHEDULED", "IN_PROGRESS", "COMPLETED", "PENDING_SIGNATURES"].includes(
      meeting.status
    )
  ) {
    return false;
  }
  const isOrganizer = Boolean(
    user?.id && meeting.organizer?.id && user.id === meeting.organizer.id
  );
  return (
    hasPerm("ADMIN_OVERRIDE") ||
    isOrganizer ||
    hasPerm("meetings:approve") ||
    canManageMeetingWorkflow(meeting, user, hasPerm)
  );
}

/**
 * Check whether the quick "Complete Meeting" action should appear in session controls.
 */
export function canShowCompleteMeeting({
  meeting,
  user,
  hasPerm,
  hasContent,
}: {
  meeting: MeetingDetail | null;
  user: User | null;
  hasPerm: (perm: string) => boolean;
  hasContent: boolean;
}): boolean {
  if (!meeting || !hasContent) return false;
  if (!["SCHEDULED", "IN_PROGRESS"].includes(meeting.status)) return false;
  return (
    hasPerm("ADMIN_OVERRIDE") || canManageMeetingWorkflow(meeting, user, hasPerm)
  );
}

export type AttendanceLockReason =
  | "NOT_STARTED"
  | "ENDED_LOCKED"
  | "CANCELLED"
  | "LOCKED_PHASE"
  | "NO_PERMISSION"
  | null;

export interface AttendancePermissions {
  canManageRoster: boolean;
  canStartSession: boolean;
  canTakeAttendance: boolean;
  canReopenAttendance: boolean;
  lockReason: AttendanceLockReason;
}

/**
 * Determine whether a participant counts as having attended, matching backend/frontend flags.
 */
export function isParticipantAttended(participant: {
  participated?: boolean | null;
  status?: string | null;
}): boolean {
  return Boolean(participant.participated || participant.status === "ATTENDED");
}

/**
 * Compute attendance and roster permissions aligned with backend guards
 * (checkAttendanceEligibility, checkMeetingLock, canUserManageAttendance, canEditFinalizedAttendance).
 */
export function getAttendancePermissions({
  meeting,
  user,
  hasPerm,
  canManageOverride = false,
}: {
  meeting: MeetingDetail | null;
  user: User | null;
  hasPerm: (perm: string) => boolean;
  canManageOverride?: boolean;
}): AttendancePermissions {
  if (!meeting) {
    return {
      canManageRoster: false,
      canStartSession: false,
      canTakeAttendance: false,
      canReopenAttendance: false,
      lockReason: "NO_PERMISSION",
    };
  }

  const hasAdminOverride = hasPerm("ADMIN_OVERRIDE");
  const isLockedStatus = isLockedMeeting(meeting.status);
  const isOrganizer = Boolean(
    user?.id && meeting.organizer?.id && user.id === meeting.organizer.id
  );
  const canManage =
    canManageOverride || canManageMeetingWorkflow(meeting, user, hasPerm);
  const hasParticipantAccess =
    isOrganizer || canManage || hasPerm("meetings:manage_participants");

  const status = meeting.status as MeetingStatus | "DRAFT";
  const isNotStarted = status === "SCHEDULED" || status === "DRAFT";
  const isEndedLocked = status === "APPROVED" || status === "COMPLETED";
  const isCancelledOrPostponed = status === "CANCELLED" || status === "POSTPONED";
  const isLockedReviewPhase =
    status === "PENDING_SIGNATURES" || status === "READY_FOR_APPROVAL";

  const canStartSession = status === "SCHEDULED" && canManage;
  const canManageRoster = (!isLockedStatus || hasAdminOverride) && hasParticipantAccess;

  if (isNotStarted) {
    return {
      canManageRoster,
      canStartSession,
      canTakeAttendance: false,
      canReopenAttendance: false,
      lockReason: "NOT_STARTED",
    };
  }

  if (isCancelledOrPostponed) {
    return {
      canManageRoster: false,
      canStartSession: false,
      canTakeAttendance: false,
      canReopenAttendance: false,
      lockReason: "CANCELLED",
    };
  }

  if (isEndedLocked) {
    return {
      canManageRoster,
      canStartSession: false,
      canTakeAttendance: false,
      canReopenAttendance: false,
      lockReason: "ENDED_LOCKED",
    };
  }

  if (!hasParticipantAccess) {
    return {
      canManageRoster: false,
      canStartSession: false,
      canTakeAttendance: false,
      canReopenAttendance: false,
      lockReason: isLockedReviewPhase ? "LOCKED_PHASE" : "NO_PERMISSION",
    };
  }

  if (isLockedReviewPhase) {
    // Reopen calls checkMeetingLock on backend, so even admins cannot call /attendance/reopen
    // until unlocked; admins can still edit/finalize attendance directly in locked phases.
    return {
      canManageRoster,
      canStartSession: false,
      canTakeAttendance: hasAdminOverride,
      canReopenAttendance: false,
      lockReason: hasAdminOverride ? null : "LOCKED_PHASE",
    };
  }

  // IN_PROGRESS: backend permits marking, finalizing, editing finalized attendance, and reopening.
  return {
    canManageRoster,
    canStartSession: false,
    canTakeAttendance: status === "IN_PROGRESS",
    canReopenAttendance: status === "IN_PROGRESS" && Boolean(meeting.attendanceFinalized),
    lockReason: null,
  };
}

export function canEditDecisionRecord(
  decision: DecisionOverviewItem,
  user: User | null,
  hasPerm: (perm: string) => boolean
): boolean {
  if (hasPerm("ADMIN_OVERRIDE")) return true;
  if (isLockedMeeting(decision.meeting?.status)) return false;
  if (hasPerm("decisions:edit:all")) return true;
  const deptId = decision.meeting?.departmentId || decision.meeting?.department?.id;
  if (hasPerm("decisions:edit:dept") && user?.department?.id && deptId === user.department.id) {
    return true;
  }
  if (hasPerm("decisions:edit:own") && user?.id === decision.meeting?.organizerId) {
    return true;
  }
  return false;
}

export function canEditActionItemRecord(
  item: ActionItem,
  user: User | null,
  hasPerm: (perm: string) => boolean
): boolean {
  if (hasPerm("ADMIN_OVERRIDE")) return true;
  if (hasPerm("action_items:edit:all")) return true;
  if (hasPerm("action_items:edit:dept") && user?.department?.id && item.department?.id === user.department.id) {
    return true;
  }
  if (hasPerm("action_items:edit:own") && user?.id) {
    const assignees = getActionItemAssignees(item);
    if (assignees.some((u) => u.id === user.id) || item.assignedTo?.id === user.id) {
      return true;
    }
  }
  return false;
}

export function getUserPermissions(user?: User | null): string[] {
  if (!user) return [];
  if (Array.isArray(user.role?.permissions)) {
    return user.role.permissions;
  }
  const flat = (user as { permissions?: unknown }).permissions;
  return Array.isArray(flat) ? (flat as string[]) : [];
}

export function hasUserPermission(
  user: User | null | undefined,
  permission: string
): boolean {
  return checkPermission(getUserPermissions(user), permission);
}

export function getDefaultHomeRoute(hasPerm: (perm: string) => boolean): string {
  if (hasPerm("dashboard:view")) return "/(app)/(tabs)";
  if (hasPerm("meetings:view")) return "/(app)/(tabs)/meetings";
  if (hasPerm("action_items:view")) return "/(app)/(tabs)/action-items";
  if (hasPerm("agenda:view")) return "/(app)/agenda";
  if (hasPerm("minutes:view")) return "/(app)/minutes";
  if (hasPerm("decisions:view")) return "/(app)/decisions";
  if (hasPerm("documents:view")) return "/(app)/documents";
  if (hasPerm("departments:view")) return "/(app)/admin/departments";
  if (hasPerm("users:view")) return "/(app)/admin/users";
  if (hasPerm("users:approve")) return "/(app)/admin/user-approvals";
  if (hasPerm("roles:view")) return "/(app)/admin/roles";
  if (hasPerm("reports:view")) return "/(app)/reports";
  if (hasPerm("settings:view")) return "/(app)/settings";
  return "/(app)/(tabs)/more";
}

export function getDefaultHomeRouteForUser(user?: User | null): string {
  return getDefaultHomeRoute((perm) => hasUserPermission(user, perm));
}

/**
 * Translate web notification links like "/meetings/abc?tab=minutes"
 * into valid Expo Router paths under /(app)/...
 */
export function resolveNotificationLink(link?: string | null): string | null {
  if (!link) return null;
  const trimmed = link.trim();
  if (trimmed.startsWith("/meetings/")) return `/(app)${trimmed}`;
  if (trimmed.startsWith("/action-items/")) return `/(app)${trimmed}`;
  if (trimmed === "/admin/user-approvals" || trimmed === "/user-approvals") {
    return "/(app)/admin/user-approvals";
  }
  if (trimmed === "/notifications") return "/(app)/notifications";
  if (trimmed === "/meetings") return "/(app)/(tabs)/meetings";
  if (trimmed === "/action-items") return "/(app)/(tabs)/action-items";
  if (trimmed === "/profile") return "/(app)/profile";
  return null;
}
