/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockShowToast = jest.fn();
const mockUpdateMeeting = jest.fn();
const mockUpdateAttendance = jest.fn();
const mockFinalizeAttendance = jest.fn();
const mockReopenAttendance = jest.fn();
const mockAddParticipants = jest.fn();
const mockListUsers = jest.fn(async (..._args: any[]) => []);

let mockCurrentUser: any = null;
let mockPerms: string[] = [];

jest.mock(
  "@react-native-async-storage/async-storage",
  () => require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../lib/files", () => ({
  buildDocumentFormData: jest.fn(),
  getDocumentViewUrl: jest.fn(),
  pickUploadDocument: jest.fn(),
  pickUploadImage: jest.fn(),
  previewOrShareDocument: jest.fn(),
  shareDownloadedDocument: jest.fn(),
}));

jest.mock("../utils/exportReport", () => ({
  exportMeetingMinutesExcel: jest.fn(),
  exportMeetingMinutesPdf: jest.fn(),
}));

jest.mock("../api/actionItems.api", () => ({
  actionItemsApi: { updateStatus: jest.fn() },
}));

jest.mock("../components/meetings/RichTextEditor", () => ({
  RichTextEditor: () => null,
}));

jest.mock("../components/meetings/RichTextEditorModal", () => ({
  RichTextEditorModal: () => null,
}));

jest.mock("../components/meetings/RichTextViewer", () => ({
  RichTextViewer: () => null,
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock("lucide-react-native", () => {
  const React = require("react");
  const { View } = require("react-native");
  return new Proxy(
    {},
    {
      get: () => (props: any) => React.createElement(View, props),
    }
  );
});

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

jest.mock("../components/ui/ConfirmDialog", () => ({
  useAlert: () => ({ alert: jest.fn(), confirm: jest.fn(async () => true) }),
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    hasPermission: (perm: string) =>
      mockPerms.includes("ADMIN_OVERRIDE") || mockPerms.includes(perm),
  }),
}));

jest.mock("../api/meetings.api", () => ({
  meetingsApi: {
    update: (...args: any[]) => mockUpdateMeeting(...args),
    updateAttendance: (...args: any[]) => mockUpdateAttendance(...args),
    finalizeAttendance: (...args: any[]) => mockFinalizeAttendance(...args),
    reopenAttendance: (...args: any[]) => mockReopenAttendance(...args),
    addParticipants: (...args: any[]) => mockAddParticipants(...args),
  },
}));

jest.mock("../api/admin.api", () => ({
  adminApi: {
    listUsers: (...args: any[]) => mockListUsers(...args),
  },
}));

import { ParticipantsTab } from "../components/meetings/MeetingDetailTabs";
import type { MeetingDetail, User } from "../types";
import { getAttendancePermissions, isParticipantAttended } from "../utils/permissions";

const baseOrganizer: User = {
  id: "u-org",
  name: "Senait Kassu",
  email: "selamkassu692@gmail.com",
  avatarColor: "#0B7A6B",
  isActive: true,
  status: "ACTIVE",
  departmentId: "d-it",
  department: {
    id: "d-it",
    name: "IT",
    code: "IT",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  roleId: "r-org",
  role: {
    id: "r-org",
    name: "Organizer",
    code: "ORGANIZER",
    isSystem: false,
    permissions: ["meetings:edit:own", "meetings:manage_participants"],
  },
};

function makeMeeting(overrides: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    id: "mtg-67",
    code: "MTG-2026-0067",
    title: "Operations Sync",
    date: "2026-11-27T00:00:00.000Z",
    startTime: "09:00",
    endTime: "10:00",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    attendanceFinalized: false,
    organizer: {
      id: "u-org",
      name: "Senait Kassu",
      email: "selamkassu692@gmail.com",
      avatarColor: "#0B7A6B",
    },
    department: { id: "d-it", name: "IT" },
    participants: [
      {
        id: "mp-1",
        meetingId: "mtg-67",
        status: "INVITED",
        isRequired: true,
        participated: false,
        user: {
          id: "u-1",
          name: "Ahununu It officer",
          email: "it@ahununulogistics.com",
          avatarColor: "#7C3AED",
          jobTitle: "cs",
        },
      },
      {
        id: "mp-2",
        meetingId: "mtg-67",
        status: "INVITED",
        isRequired: true,
        participated: false,
        user: {
          id: "u-2",
          name: "Amde Birhan",
          email: "amde@ahununulogistics.com",
          avatarColor: "#1F9D63",
          jobTitle: "Software Developer",
        },
      },
      {
        id: "mp-3",
        meetingId: "mtg-67",
        status: "ACCEPTED",
        isRequired: true,
        participated: false,
        user: {
          id: "u-org",
          name: "Selam Kassu",
          email: "selamkassu692@gmail.com",
          avatarColor: "#0F172A",
          jobTitle: "IT",
        },
      },
    ],
    agendaItems: [],
    minutes: [],
    decisions: [],
    actionItems: [],
    documents: [],
    participantSignatures: [],
    ...overrides,
  };
}

describe("Attendance permissions parity with backend", () => {
  it("blocks attendance until meeting starts, even for ADMIN_OVERRIDE", () => {
    const scheduled = makeMeeting({ status: "SCHEDULED" });
    const adminPerms = getAttendancePermissions({
      meeting: scheduled,
      user: baseOrganizer,
      hasPerm: (p) => p === "ADMIN_OVERRIDE",
    });

    expect(adminPerms.canStartSession).toBe(true);
    expect(adminPerms.canTakeAttendance).toBe(false);
    expect(adminPerms.canReopenAttendance).toBe(false);
    expect(adminPerms.lockReason).toBe("NOT_STARTED");
  });

  it("allows IN_PROGRESS attendance marking and reopening when finalized", () => {
    const inProgressFinalized = makeMeeting({
      status: "IN_PROGRESS",
      attendanceFinalized: true,
    });
    const organizerNoEditPerm = getAttendancePermissions({
      meeting: inProgressFinalized,
      user: baseOrganizer,
      hasPerm: () => false,
    });

    expect(organizerNoEditPerm.canTakeAttendance).toBe(true);
    expect(organizerNoEditPerm.canReopenAttendance).toBe(true);
    expect(organizerNoEditPerm.lockReason).toBeNull();
  });

  it("prevents doomed reopen during PENDING_SIGNATURES and locks ENDED meetings", () => {
    const pendingSigs = makeMeeting({
      status: "PENDING_SIGNATURES",
      attendanceFinalized: true,
    });
    const managerPerms = getAttendancePermissions({
      meeting: pendingSigs,
      user: baseOrganizer,
      hasPerm: (p) => p === "meetings:edit:own",
    });
    expect(managerPerms.canTakeAttendance).toBe(false);
    expect(managerPerms.canReopenAttendance).toBe(false);
    expect(managerPerms.lockReason).toBe("LOCKED_PHASE");

    const adminPerms = getAttendancePermissions({
      meeting: pendingSigs,
      user: baseOrganizer,
      hasPerm: (p) => p === "ADMIN_OVERRIDE",
    });
    expect(adminPerms.canTakeAttendance).toBe(true);
    expect(adminPerms.canReopenAttendance).toBe(false);

    const completed = makeMeeting({ status: "COMPLETED" });
    const adminCompleted = getAttendancePermissions({
      meeting: completed,
      user: baseOrganizer,
      hasPerm: (p) => p === "ADMIN_OVERRIDE",
    });
    expect(adminCompleted.canTakeAttendance).toBe(false);
    expect(adminCompleted.lockReason).toBe("ENDED_LOCKED");
  });

  it("treats participated or ATTENDED status as attended", () => {
    expect(isParticipantAttended({ participated: true, status: "INVITED" })).toBe(true);
    expect(isParticipantAttended({ participated: false, status: "ATTENDED" })).toBe(true);
    expect(isParticipantAttended({ participated: false, status: "ACCEPTED" })).toBe(false);
  });
});

describe("ParticipantsTab attendance flows", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentUser = baseOrganizer;
    mockPerms = ["meetings:edit:own", "meetings:manage_participants"];
  });

  it("guides users to start a SCHEDULED meeting before marking attendance", async () => {
    const onReload = jest.fn(async () => undefined);
    const onMeetingUpdated = jest.fn();
    mockUpdateMeeting.mockResolvedValueOnce(makeMeeting({ status: "IN_PROGRESS" }));

    const { getByText, queryByText } = await render(
      <ParticipantsTab
        meeting={makeMeeting({ status: "SCHEDULED", attendanceFinalized: false })}
        canManage
        isLocked={false}
        onReload={onReload}
        onMeetingUpdated={onMeetingUpdated}
      />
    );

    expect(getByText("Attendance is not yet open")).toBeTruthy();
    expect(queryByText("Finalize Roster")).toBeNull();

    await fireEvent.press(getByText("Start Meeting"));

    await waitFor(() => {
      expect(mockUpdateMeeting).toHaveBeenCalledWith("mtg-67", { status: "IN_PROGRESS" });
      expect(onReload).toHaveBeenCalled();
    });
  });

  it("toggles single attendance and finalizes roster via confirmation modal", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const onReload = jest.fn(async () => undefined);
    const onMeetingUpdated = jest.fn();
    mockUpdateAttendance.mockResolvedValueOnce({ id: "mp-1", participated: true });
    mockFinalizeAttendance.mockResolvedValueOnce(makeMeeting({ attendanceFinalized: true }));

    const { getAllByText, getByText } = await render(
      <ParticipantsTab
        meeting={makeMeeting({ status: "IN_PROGRESS", attendanceFinalized: false })}
        canManage
        isLocked={false}
        onReload={onReload}
        onMeetingUpdated={onMeetingUpdated}
      />
    );

    await fireEvent.press(getAllByText("Attended")[0]);
    await waitFor(() => {
      expect(mockUpdateAttendance).toHaveBeenCalledWith("mtg-67", "mp-1", true);
      expect(onMeetingUpdated).toHaveBeenCalled();
    });

    await fireEvent.press(getByText("Finalize Roster"));
    await waitFor(() => {
      expect(getByText("Finalize Attendance Roster")).toBeTruthy();
    });

    await fireEvent.press(getByText("Mark all Attended"));
    expect(getByText("3 of 3 present (100%)")).toBeTruthy();

    await fireEvent.press(getByText("Confirm & Finalize"));
    await waitFor(() => {
      expect(mockFinalizeAttendance).toHaveBeenCalledWith("mtg-67", [
        { participantId: "mp-1", status: "ATTENDED" },
        { participantId: "mp-2", status: "ATTENDED" },
        { participantId: "mp-3", status: "ATTENDED" },
      ]);
    });

    const textNodeErrors = errorSpy.mock.calls.filter((call) =>
      String(call[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("allows editing and reopening finalized IN_PROGRESS attendance", async () => {
    const onReload = jest.fn(async () => undefined);
    const onMeetingUpdated = jest.fn();
    mockReopenAttendance.mockResolvedValueOnce(makeMeeting({ attendanceFinalized: false }));

    const { getAllByText, getByText } = await render(
      <ParticipantsTab
        meeting={makeMeeting({ status: "IN_PROGRESS", attendanceFinalized: true })}
        canManage
        isLocked={false}
        onReload={onReload}
        onMeetingUpdated={onMeetingUpdated}
      />
    );

    expect(getByText("Attendance is finalized")).toBeTruthy();
    expect(getByText("Edit Roster")).toBeTruthy();
    expect(getAllByText("Attended")).toHaveLength(3);

    await fireEvent.press(getByText("Reopen"));
    await waitFor(() => {
      expect(mockReopenAttendance).toHaveBeenCalledWith("mtg-67");
      expect(onMeetingUpdated).toHaveBeenCalled();
    });
  });

  it("hides blocked Reopen during PENDING_SIGNATURES for ADMIN_OVERRIDE while allowing Edit Roster", async () => {
    mockPerms = ["ADMIN_OVERRIDE"];
    const onReload = jest.fn(async () => undefined);
    const { getByText, queryByText } = await render(
      <ParticipantsTab
        meeting={makeMeeting({ status: "PENDING_SIGNATURES", attendanceFinalized: true })}
        canManage
        isLocked={false}
        onReload={onReload}
      />
    );

    expect(getByText("Edit Roster")).toBeTruthy();
    expect(queryByText("Reopen")).toBeNull();
  });
});
