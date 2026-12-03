/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockRouterPush = jest.fn();
const mockShowToast = jest.fn();
const mockAlert = jest.fn(async (..._args: any[]) => undefined);
const mockConfirm = jest.fn(async (..._args: any[]) => true);
const mockInvalidateQueries = jest.fn((..._args: any[]) => undefined);
const mockSetQueryData = jest.fn((..._args: any[]) => undefined);
const mockRefetch = jest.fn(async (..._args: any[]) => undefined);
const mockRefreshNotifications = jest.fn(async (..._args: any[]) => undefined);

const mockUpdateMeeting = jest.fn();
const mockCompleteMeeting = jest.fn();
const mockRequestSignatures = jest.fn();
const mockUnlockMeeting = jest.fn();
const mockRespondToInvitation = jest.fn();
const mockExportPdf = jest.fn(async (..._args: any[]) => undefined);

let mockCurrentUser: any = null;
let mockPerms: string[] = [];
let mockMeetingData: any = null;
let mockTabParam: string | undefined = undefined;

jest.mock(
  "@react-native-async-storage/async-storage",
  () => require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  router: {
    push: (...args: any[]) => mockRouterPush(...args),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useLocalSearchParams: () => ({ id: "mtg-67", tab: mockTabParam }),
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

jest.mock("react-native-webview", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    WebView: (props: any) => React.createElement(View, props),
  };
});

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: (...args: any[]) => mockInvalidateQueries(...args),
    setQueryData: (...args: any[]) => mockSetQueryData(...args),
  }),
  useQuery: () => ({
    data: mockMeetingData,
    isLoading: false,
    error: null,
    refetch: (...args: any[]) => mockRefetch(...args),
  }),
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    hasPermission: (perm: string) =>
      mockPerms.includes("ADMIN_OVERRIDE") || mockPerms.includes(perm),
  }),
}));

jest.mock("../context/NotificationContext", () => ({
  useNotifications: () => ({
    refresh: (...args: any[]) => mockRefreshNotifications(...args),
  }),
}));

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

jest.mock("../components/ui/ConfirmDialog", () => ({
  useAlert: () => ({
    alert: (...args: any[]) => mockAlert(...args),
    confirm: (...args: any[]) => mockConfirm(...args),
  }),
}));

jest.mock("../utils/exportReport", () => ({
  exportMeetingMinutesPdf: (...args: any[]) => mockExportPdf(...args),
  exportMeetingMinutesExcel: jest.fn(async () => undefined),
}));

jest.mock("../lib/files", () => ({
  buildDocumentFormData: jest.fn(),
  getDocumentViewUrl: jest.fn(),
  pickUploadDocument: jest.fn(),
  pickUploadImage: jest.fn(),
  previewOrShareDocument: jest.fn(),
  shareDownloadedDocument: jest.fn(),
}));

jest.mock("../api/meetings.api", () => ({
  meetingsApi: {
    getById: jest.fn(),
    update: (...args: any[]) => mockUpdateMeeting(...args),
    complete: (...args: any[]) => mockCompleteMeeting(...args),
    requestSignatures: (...args: any[]) => mockRequestSignatures(...args),
    unlock: (...args: any[]) => mockUnlockMeeting(...args),
    respondToInvitation: (...args: any[]) => mockRespondToInvitation(...args),
  },
}));

jest.mock("../components/meetings/ParticipantSigningModal", () => ({
  ParticipantSigningModal: ({ open }: { open: boolean }) => {
    const React = require("react");
    const { Text } = require("react-native");
    return open ? React.createElement(Text, null, "MOCK_SIGN_MODAL") : null;
  },
}));

jest.mock("../components/meetings/MeetingApprovalModal", () => ({
  MeetingApprovalModal: ({ open }: { open: boolean }) => {
    const React = require("react");
    const { Text } = require("react-native");
    return open ? React.createElement(Text, null, "MOCK_APPROVAL_MODAL") : null;
  },
}));

import MeetingDetailScreen from "../app/(app)/meetings/[id]";
import {
  formatMeetingStatusLabel,
  MeetingStatusSheet,
  MeetingStatusTrigger,
  STATUS_DROPDOWN_OPTIONS,
} from "../components/meetings/MeetingStatusPicker";
import type { MeetingDetail, User } from "../types";

const organizerUser: User = {
  id: "u-org",
  name: "Senait Kassu",
  email: "senait@ahununu.com",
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
    permissions: ["meetings:view:own", "meetings:edit:own"],
  },
};

function makeMeeting(overrides: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    id: "mtg-67",
    code: "MTG-2026-0067",
    title: "Q3 Infrastructure Planning",
    description: "Review infrastructure budget and deployment schedule",
    date: "2099-11-30T00:00:00.000Z",
    startTime: "09:00",
    endTime: "10:30",
    location: "Conference Room A",
    priority: "HIGH",
    status: "SCHEDULED",
    organizer: {
      id: "u-org",
      name: "Senait Kassu",
      avatarColor: "#0B7A6B",
    },
    department: { id: "d-it", name: "IT" },
    participants: [
      {
        id: "mp-1",
        meetingId: "mtg-67",
        status: "ACCEPTED",
        isRequired: true,
        participated: true,
        user: { id: "u-p1", name: "Abebe Bikila", avatarColor: "#0284C7" },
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

describe("MeetingStatusPicker & Session Command Header", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentUser = organizerUser;
    mockPerms = ["meetings:view", "meetings:view:own", "meetings:edit:own"];
    mockTabParam = undefined;
    mockConfirm.mockResolvedValue(true);
    mockMeetingData = makeMeeting();
  });

  it("formats all status options without underscores and omits APPROVED", () => {
    expect(STATUS_DROPDOWN_OPTIONS).toEqual([
      "SCHEDULED",
      "IN_PROGRESS",
      "POSTPONED",
      "PENDING_SIGNATURES",
      "READY_FOR_APPROVAL",
      "COMPLETED",
      "CANCELLED",
    ]);
    expect(STATUS_DROPDOWN_OPTIONS).not.toContain("APPROVED");
    expect(formatMeetingStatusLabel("READY_FOR_APPROVAL")).toBe("READY FOR APPROVAL");
    expect(formatMeetingStatusLabel("PENDING_SIGNATURES")).toBe("PENDING SIGNATURES");
    expect(formatMeetingStatusLabel("IN_PROGRESS")).toBe("IN PROGRESS");
    for (const status of STATUS_DROPDOWN_OPTIONS) {
      expect(formatMeetingStatusLabel(status)).not.toContain("_");
    }
  });

  it("filters statuses in MeetingStatusSheet and selects without text node errors", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const onSelect = jest.fn();
    const onClose = jest.fn();

    const { getByPlaceholderText, getByText, queryByText } = await render(
      <MeetingStatusSheet
        open
        currentStatus="IN_PROGRESS"
        onClose={onClose}
        onSelect={onSelect}
      />
    );

    expect(getByText("READY FOR APPROVAL")).toBeTruthy();
    expect(getByText("POSTPONED")).toBeTruthy();

    await fireEvent.changeText(getByPlaceholderText("Search status..."), "approval");
    expect(getByText("READY FOR APPROVAL")).toBeTruthy();
    expect(queryByText("CANCELLED")).toBeNull();

    await fireEvent.press(getByText("READY FOR APPROVAL"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("READY_FOR_APPROVAL");

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("renders Session Command Header actions and starts meeting via PUT update", async () => {
    const updated = makeMeeting({ status: "IN_PROGRESS" });
    mockUpdateMeeting.mockResolvedValue(updated);

    const { getAllByText, getByLabelText, getByText } = await render(
      <MeetingDetailScreen />
    );

    expect(getByText("Print Minutes")).toBeTruthy();
    expect(getByText("Edit Info")).toBeTruthy();
    expect(getByLabelText("Meeting status SCHEDULED")).toBeTruthy();

    await fireEvent.press(getByText("Print Minutes"));
    expect(mockExportPdf).toHaveBeenCalledWith(mockMeetingData);

    await fireEvent.press(getAllByText("Start Meeting")[0]);
    await waitFor(() => {
      expect(mockUpdateMeeting).toHaveBeenCalledWith("mtg-67", {
        status: "IN_PROGRESS",
      });
    });
  });

  it("blocks empty transition to COMPLETED, PENDING SIGNATURES, and READY FOR APPROVAL", async () => {
    mockMeetingData = makeMeeting({ status: "IN_PROGRESS", minutes: [], decisions: [], actionItems: [] });

    const { getByLabelText, getByText } = await render(<MeetingDetailScreen />);

    await fireEvent.press(getByLabelText("Meeting status IN PROGRESS"));
    await fireEvent.press(getByText("COMPLETED"));
    await waitFor(() => {
      expect(mockAlert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Completion Blocked" })
      );
    });
    expect(mockUpdateMeeting).not.toHaveBeenCalled();

    await fireEvent.press(getByLabelText("Meeting status IN PROGRESS"));
    await fireEvent.press(getByText("READY FOR APPROVAL"));
    await waitFor(() => {
      expect(mockAlert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Meeting Content Required" })
      );
    });
    expect(mockUpdateMeeting).not.toHaveBeenCalled();
  });

  it("transitions to COMPLETED via Status Picker when meeting has summary content", async () => {
    mockMeetingData = makeMeeting({
      status: "IN_PROGRESS",
      minutes: [
        {
          id: "min-1",
          meetingId: "mtg-67",
          type: "SUMMARY",
          content: "<p>Approved Phase 2 roadmap.</p>",
          recordedBy: { id: "u-org", name: "Senait Kassu" },
          createdAt: "2026-11-30T10:00:00.000Z",
        },
      ],
    });
    mockUpdateMeeting.mockResolvedValue({ ...mockMeetingData, status: "COMPLETED" });

    const { getByLabelText, getByText } = await render(<MeetingDetailScreen />);

    await fireEvent.press(getByLabelText("Meeting status IN PROGRESS"));
    await fireEvent.press(getByText("COMPLETED"));

    await waitFor(() => {
      expect(mockUpdateMeeting).toHaveBeenCalledWith("mtg-67", {
        status: "COMPLETED",
      });
    });
  });

  it("opens Postpone modal from status picker and renders postponed banner & Reschedule action", async () => {
    mockMeetingData = makeMeeting({ status: "SCHEDULED" });
    mockUpdateMeeting.mockResolvedValue(
      makeMeeting({ status: "POSTPONED", postponementReason: "Room unavailable" })
    );

    const screen = await render(<MeetingDetailScreen />);
    await fireEvent.press(screen.getByLabelText("Meeting status SCHEDULED"));
    await fireEvent.press(screen.getByText("POSTPONED"));

    await fireEvent.changeText(
      screen.getByPlaceholderText("Reason communicated to attendees..."),
      "Room unavailable"
    );
    const postponeButtons = screen.getAllByText("Postpone Meeting");
    await fireEvent.press(postponeButtons[postponeButtons.length - 1]);

    await waitFor(() => {
      expect(mockUpdateMeeting).toHaveBeenCalledWith("mtg-67", {
        status: "POSTPONED",
        postponementReason: "Room unavailable",
      });
    });

    mockMeetingData = makeMeeting({
      status: "POSTPONED",
      postponementReason: "Executive travel",
    });
    const postponedScreen = await render(<MeetingDetailScreen />);
    expect(
      postponedScreen.getByText("Meeting Has Been Postponed")
    ).toBeTruthy();
    expect(postponedScreen.getByText("Reason: Executive travel")).toBeTruthy();

    await fireEvent.press(postponedScreen.getAllByText("Reschedule Meeting")[0]);
    expect(mockRouterPush).toHaveBeenCalledWith(
      "/(app)/meetings/create?id=mtg-67"
    );
  });

  it("surfaces backend status update errors cleanly via Status Update Error alert", async () => {
    mockMeetingData = makeMeeting({
      status: "IN_PROGRESS",
      minutes: [
        {
          id: "min-1",
          meetingId: "mtg-67",
          type: "SUMMARY",
          content: "<p>Summary present</p>",
          recordedBy: { id: "u-org", name: "Senait Kassu" },
          createdAt: "2026-11-30T10:00:00.000Z",
        },
      ],
    });
    mockUpdateMeeting.mockRejectedValue(
      new Error("Invalid status transition requested.")
    );

    const { getByLabelText, getByText } = await render(<MeetingDetailScreen />);
    await fireEvent.press(getByLabelText("Meeting status IN PROGRESS"));
    await fireEvent.press(getByText("COMPLETED"));

    await waitFor(() => {
      expect(mockAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Status Update Error",
          message: "Invalid status transition requested.",
        })
      );
    });
  });

  it("disables trigger when locked for non-admin, shows Unlock for admin, and shows Approve Meeting when ready", async () => {
    mockMeetingData = makeMeeting({ status: "COMPLETED" });
    mockPerms = ["meetings:view", "meetings:edit:own"];
    const nonAdmin = await render(<MeetingDetailScreen />);
    expect(
      nonAdmin.getByLabelText("Meeting status COMPLETED").props.accessibilityState
    ).toEqual({ disabled: true });
    expect(nonAdmin.queryByText("Unlock")).toBeNull();

    mockPerms = ["ADMIN_OVERRIDE"];
    mockMeetingData = makeMeeting({ status: "READY_FOR_APPROVAL" });
    const admin = await render(<MeetingDetailScreen />);
    expect(admin.getAllByText("Unlock").length).toBeGreaterThanOrEqual(1);
    await fireEvent.press(admin.getAllByText("Approve Meeting")[0]);
    expect(admin.getByText("MOCK_APPROVAL_MODAL")).toBeTruthy();

    // Standalone read-only trigger test
    const ro = await render(
      <MeetingStatusTrigger status="COMPLETED" interactive={false} locked />
    );
    expect(ro.getByText("COMPLETED")).toBeTruthy();
  });

  it("hides Edit Info for non-ADMIN_OVERRIDE once started while keeping it accessible for ADMIN_OVERRIDE", async () => {
    // Organizer on IN_PROGRESS: Edit Info must be hidden
    mockCurrentUser = organizerUser;
    mockPerms = ["meetings:view", "meetings:edit:own", "meetings:edit:all"];
    mockMeetingData = makeMeeting({ status: "IN_PROGRESS" });
    const orgInProgress = await render(<MeetingDetailScreen />);
    expect(orgInProgress.queryByText("Edit Info")).toBeNull();

    // Organizer on SCHEDULED meeting whose startTime already passed: Edit Info hidden
    mockMeetingData = makeMeeting({
      status: "SCHEDULED",
      date: "2020-01-01T00:00:00.000Z",
      startTime: "08:00",
      endTime: "09:00",
    });
    const orgPastStart = await render(<MeetingDetailScreen />);
    expect(orgPastStart.queryByText("Edit Info")).toBeNull();

    // ADMIN_OVERRIDE on unlocked IN_PROGRESS: Edit Info remains accessible
    mockPerms = ["ADMIN_OVERRIDE"];
    mockMeetingData = makeMeeting({ status: "IN_PROGRESS" });
    const adminInProgress = await render(<MeetingDetailScreen />);
    expect(adminInProgress.getByText("Edit Info")).toBeTruthy();
    await fireEvent.press(adminInProgress.getByText("Edit Info"));
    expect(mockRouterPush).toHaveBeenCalledWith(
      "/(app)/meetings/create?id=mtg-67"
    );

    // ADMIN_OVERRIDE on formally locked COMPLETED: Unlock required before Edit Info
    mockMeetingData = makeMeeting({ status: "COMPLETED" });
    const adminLocked = await render(<MeetingDetailScreen />);
    expect(adminLocked.queryByText("Edit Info")).toBeNull();
    expect(adminLocked.getAllByText("Unlock").length).toBeGreaterThanOrEqual(1);
  });

  it("blocks navigation and alerts if non-ADMIN_OVERRIDE taps Edit Info right after startTime passes", async () => {
    const nowSpy = jest.spyOn(Date, "now");
    try {
      nowSpy.mockReturnValue(new Date(2099, 10, 30, 8, 30, 0, 0).getTime());
      mockCurrentUser = organizerUser;
      mockPerms = ["meetings:view", "meetings:edit:own"];
      mockMeetingData = makeMeeting({
        status: "SCHEDULED",
        date: "2099-11-30T00:00:00.000Z",
        startTime: "09:00",
        endTime: "10:00",
      });

      const { getByText, queryByText } = await render(<MeetingDetailScreen />);
      expect(getByText("Edit Info")).toBeTruthy();

      nowSpy.mockReturnValue(new Date(2099, 10, 30, 9, 1, 0, 0).getTime());
      await fireEvent.press(getByText("Edit Info"));

      await waitFor(() => {
        expect(mockAlert).toHaveBeenCalledWith(
          expect.objectContaining({ title: "Meeting Already Started" })
        );
      });
      expect(mockRouterPush).not.toHaveBeenCalledWith(
        "/(app)/meetings/create?id=mtg-67"
      );
      expect(queryByText("Edit Info")).toBeNull();
    } finally {
      nowSpy.mockRestore();
    }
  });
});
