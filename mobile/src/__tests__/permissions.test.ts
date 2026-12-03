/// <reference types="jest" />

import {
  canEditActionItemRecord,
  canEditMeetingRecord,
  checkPermission,
  getDefaultHomeRoute,
  getDefaultHomeRouteForUser,
  getMeetingEditAccess,
  hasMeetingStarted,
  hasUserPermission,
  resolveNotificationLink,
} from "../utils/permissions";
import type { ActionItem, MeetingListItem, User } from "../types";

const sampleUser: User = {
  id: "user-1",
  name: "Abebe Kebede",
  email: "abebe@ahununulogistics.com",
  avatarColor: "#0B7A6B",
  isActive: true,
  status: "ACTIVE",
  departmentId: "dept-ops",
  department: {
    id: "dept-ops",
    name: "Operations",
    code: "OPS",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  roleId: "role-coord",
  role: {
    id: "role-coord",
    name: "Coordinator",
    code: "COORDINATOR",
    isSystem: false,
    permissions: ["meetings:view:dept"],
  },
};

describe("RBAC permissions & guards", () => {
  it("supports exact permissions, un-scoped resource prefixes, and ADMIN_OVERRIDE", () => {
    expect(checkPermission(["meetings:view:own"], "meetings:view")).toBe(true);
    expect(checkPermission(["meetings:view:own"], "meetings:view:all")).toBe(false);
    expect(checkPermission(["ADMIN_OVERRIDE"], "roles:delete")).toBe(true);
  });

  it("blocks started/locked edits for standard editors while allowing unlocked started edits for ADMIN_OVERRIDE", () => {
    const futureMeeting: MeetingListItem = {
      id: "m-1",
      code: "MTG-001",
      title: "Future Planning",
      date: "2099-05-01T00:00:00.000Z",
      startTime: "10:00",
      endTime: "11:00",
      priority: "MEDIUM",
      status: "SCHEDULED",
      department: { id: "dept-ops", name: "Operations" },
      organizer: { id: "user-1", name: "Abebe Kebede", avatarColor: "#0B7A6B" },
      _count: { participants: 2, actionItems: 1, agendaItems: 1 },
    };

    expect(hasMeetingStarted(futureMeeting)).toBe(false);
    expect(
      canEditMeetingRecord(futureMeeting, sampleUser, (p) => p === "meetings:edit:own")
    ).toBe(true);

    // Past startTime while still SCHEDULED: blocked for organizer/manager, allowed for ADMIN_OVERRIDE
    const pastStartMeeting: MeetingListItem = {
      ...futureMeeting,
      date: "2020-01-01T00:00:00.000Z",
      startTime: "09:00",
    };
    expect(hasMeetingStarted(pastStartMeeting)).toBe(true);
    expect(
      canEditMeetingRecord(pastStartMeeting, sampleUser, (p) => p === "meetings:edit:all")
    ).toBe(false);
    expect(
      canEditMeetingRecord(pastStartMeeting, sampleUser, (p) => p === "ADMIN_OVERRIDE")
    ).toBe(true);

    // IN_PROGRESS: blocked for non-ADMIN_OVERRIDE, allowed for ADMIN_OVERRIDE
    const inProgressMeeting: MeetingListItem = { ...futureMeeting, status: "IN_PROGRESS" };
    expect(hasMeetingStarted(inProgressMeeting)).toBe(true);
    expect(
      canEditMeetingRecord(inProgressMeeting, sampleUser, (p) => p === "meetings:edit:own")
    ).toBe(false);
    expect(
      getMeetingEditAccess({
        meeting: inProgressMeeting,
        user: sampleUser,
        hasPerm: (p) => p === "meetings:edit:all",
      }).blockReason
    ).toBe("STARTED");
    expect(
      canEditMeetingRecord(inProgressMeeting, sampleUser, (p) => p === "ADMIN_OVERRIDE")
    ).toBe(true);

    // Formally locked statuses require Unlock first (including ADMIN_OVERRIDE)
    const approvedMeeting: MeetingListItem = { ...futureMeeting, status: "APPROVED" };
    expect(hasMeetingStarted(approvedMeeting)).toBe(true);
    expect(
      canEditMeetingRecord(approvedMeeting, sampleUser, (p) => p === "meetings:edit:all")
    ).toBe(false);
    expect(
      canEditMeetingRecord(approvedMeeting, sampleUser, (p) => p === "ADMIN_OVERRIDE")
    ).toBe(false);
    expect(
      getMeetingEditAccess({
        meeting: approvedMeeting,
        user: sampleUser,
        hasPerm: (p) => p === "ADMIN_OVERRIDE",
      }).blockReason
    ).toBe("LOCKED");

    // POSTPONED hides Edit Info but permits Reschedule
    const postponedMeeting: MeetingListItem = { ...futureMeeting, status: "POSTPONED" };
    const postponedAccess = getMeetingEditAccess({
      meeting: postponedMeeting,
      user: sampleUser,
      hasPerm: (p) => p === "meetings:edit:own",
    });
    expect(postponedAccess.canEditDetails).toBe(false);
    expect(postponedAccess.canReschedule).toBe(true);
  });

  it("checks action item assignee ownership for :own edits", () => {
    const item: ActionItem = {
      id: "act-1",
      code: "ACT-001",
      meetingId: "m-1",
      title: "Dispatch Manifest",
      status: "PENDING",
      priority: "HIGH",
      progressPercent: 0,
      deadline: "2026-12-01T00:00:00.000Z",
      overdue: false,
      assignedTo: { id: "user-2", name: "Other Staff", avatarColor: "#2563EB" },
      department: { id: "dept-other", name: "Finance" },
      assignees: [
        {
          id: "assign-1",
          userId: "user-1",
          user: { id: "user-1", name: "Abebe Kebede", avatarColor: "#0B7A6B" },
        },
      ],
    };

    expect(
      canEditActionItemRecord(item, sampleUser, (p) => p === "action_items:edit:own")
    ).toBe(true);
    expect(
      canEditActionItemRecord(item, sampleUser, (p) => p === "action_items:edit:dept")
    ).toBe(false);
  });

  it("resolves default home route and deep notification links", () => {
    expect(getDefaultHomeRoute((p) => p === "dashboard:view")).toBe("/(app)/(tabs)");
    expect(getDefaultHomeRoute((p) => p === "meetings:view")).toBe("/(app)/(tabs)/meetings");
    expect(getDefaultHomeRoute(() => false)).toBe("/(app)/(tabs)/more");

    const participantUser: User = {
      ...sampleUser,
      role: {
        id: "r-part",
        name: "Participant",
        code: "PARTICIPANT",
        isSystem: true,
        permissions: ["meetings:view:own", "action_items:view:own", "dashboard:view"],
      },
    };
    expect(hasUserPermission(participantUser, "dashboard:view")).toBe(true);
    expect(hasUserPermission(participantUser, "meetings:view")).toBe(true);
    expect(getDefaultHomeRouteForUser(participantUser)).toBe("/(app)/(tabs)");

    expect(resolveNotificationLink("/meetings/m-9?tab=minutes")).toBe(
      "/(app)/meetings/m-9?tab=minutes"
    );
    expect(resolveNotificationLink("/action-items/a-2")).toBe("/(app)/action-items/a-2");
    expect(resolveNotificationLink("/user-approvals")).toBe("/(app)/admin/user-approvals");
    expect(resolveNotificationLink("/meetings")).toBe("/(app)/(tabs)/meetings");
    expect(resolveNotificationLink(null)).toBeNull();
  });
});
