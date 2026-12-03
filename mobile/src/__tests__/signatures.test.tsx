/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockShowToast = jest.fn((..._args: any[]) => undefined);
const mockRequestSignatures = jest.fn();
const mockApiPost = jest.fn(async (..._args: any[]) => ({ data: { id: "mtg-67" } }));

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

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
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

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

jest.mock("../components/ui/ConfirmDialog", () => ({
  useAlert: () => ({ alert: jest.fn(), confirm: jest.fn(async () => true) }),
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

jest.mock("../api/admin.api", () => ({
  adminApi: { listUsers: jest.fn(async () => []) },
}));

jest.mock("../api/client", () => ({
  api: {
    get: jest.fn(),
    post: (...args: any[]) => mockApiPost(...args),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    hasPermission: (perm: string) =>
      mockPerms.includes("ADMIN_OVERRIDE") || mockPerms.includes(perm),
  }),
}));

import { meetingsApi } from "../api/meetings.api";
import { MinutesTab } from "../components/meetings/MeetingDetailTabs";
import type { MeetingDetail, User } from "../types";
import {
  canRequestMeetingSignatures,
  canShowCompleteMeeting,
  hasMeetingEnded,
} from "../utils/permissions";

const baseOrganizer: User = {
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
    permissions: ["minutes:view"],
  },
};

function makeMeeting(overrides: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    id: "mtg-67",
    code: "MTG-2026-0067",
    title: "Q3 Infrastructure Planning",
    date: "2026-11-30T00:00:00.000Z",
    startTime: "09:00",
    endTime: "10:30",
    priority: "HIGH",
    status: "COMPLETED",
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
    minutes: [
      {
        id: "min-1",
        meetingId: "mtg-67",
        type: "SUMMARY",
        content: "<p>Finalized server migration timeline.</p>",
        recordedBy: { id: "u-org", name: "Senait Kassu" },
        createdAt: "2026-11-30T10:30:00.000Z",
      },
    ],
    decisions: [],
    actionItems: [],
    documents: [],
    participantSignatures: [],
    ...overrides,
  };
}

describe("Signature workflow permissions & MinutesTab controls", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentUser = baseOrganizer;
    mockPerms = ["minutes:view"];
    mockRequestSignatures.mockResolvedValue(makeMeeting({ status: "PENDING_SIGNATURES" }));
  });

  it("allows signature requests for organizers/approvers across active/completed/pending phases", () => {
    const hasPerm = (p: string) => mockPerms.includes(p);

    for (const status of [
      "SCHEDULED",
      "IN_PROGRESS",
      "COMPLETED",
      "PENDING_SIGNATURES",
    ] as const) {
      expect(
        canRequestMeetingSignatures({
          meeting: makeMeeting({ status }),
          user: baseOrganizer,
          hasPerm,
        })
      ).toBe(true);
    }

    for (const status of ["READY_FOR_APPROVAL", "APPROVED", "CANCELLED", "POSTPONED"] as const) {
      expect(
        canRequestMeetingSignatures({
          meeting: makeMeeting({ status }),
          user: baseOrganizer,
          hasPerm,
        })
      ).toBe(false);
    }

    expect(
      canRequestMeetingSignatures({
        meeting: makeMeeting({ status: "COMPLETED" }),
        user: { ...baseOrganizer, id: "u-other" },
        hasPerm: (p) => p === "meetings:approve",
      })
    ).toBe(true);

    expect(
      canRequestMeetingSignatures({
        meeting: makeMeeting({ status: "COMPLETED" }),
        user: { ...baseOrganizer, id: "u-other" },
        hasPerm: () => false,
      })
    ).toBe(false);
  });

  it("evaluates hasMeetingEnded and canShowCompleteMeeting accurately", () => {
    expect(hasMeetingEnded(makeMeeting({ status: "COMPLETED" }))).toBe(true);
    expect(
      hasMeetingEnded(
        makeMeeting({
          status: "IN_PROGRESS",
          date: "2099-01-01T00:00:00.000Z",
          endTime: "23:59",
        })
      )
    ).toBe(false);
    expect(
      canShowCompleteMeeting({
        meeting: makeMeeting({ status: "IN_PROGRESS" }),
        user: baseOrganizer,
        hasPerm: (p) => p === "meetings:edit:own",
        hasContent: true,
      })
    ).toBe(true);
    expect(
      canShowCompleteMeeting({
        meeting: makeMeeting({ status: "IN_PROGRESS" }),
        user: baseOrganizer,
        hasPerm: (p) => p === "meetings:edit:own",
        hasContent: false,
      })
    ).toBe(false);
  });

  it("sends explicit empty JSON object when calling meetingsApi.requestSignatures", async () => {
    await meetingsApi.requestSignatures("mtg-67");
    expect(mockApiPost).toHaveBeenCalledWith("/meetings/mtg-67/request-signatures", {});
  });

  it("lets organizer initiate signature requests directly from MinutesTab after meeting ends", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const onReload = jest.fn(async () => undefined);

    const { getByText } = await render(
      <MinutesTab
        meeting={makeMeeting({ status: "COMPLETED" })}
        canManage
        isLocked
        onReload={onReload}
      />
    );

    expect(getByText("Minutes & Digital Signatures")).toBeTruthy();
    await fireEvent.press(getByText("Request Signatures"));

    await waitFor(() => {
      expect(mockApiPost).toHaveBeenCalledWith(
        "/meetings/mtg-67/request-signatures",
        {}
      );
      expect(onReload).toHaveBeenCalled();
    });

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("disables Request Signatures with clear guidance when locked completed meeting has no content", async () => {
    const { getByText } = await render(
      <MinutesTab
        meeting={makeMeeting({ status: "COMPLETED", minutes: [], decisions: [], actionItems: [] })}
        canManage
        isLocked
        onReload={jest.fn(async () => undefined)}
      />
    );

    expect(
      getByText(/Unlock the meeting to add a Meeting Summary, Decision, or Action Item/)
    ).toBeTruthy();
    await fireEvent.press(getByText("Request Signatures"));
    expect(mockApiPost).not.toHaveBeenCalled();
  });

  it("renders PENDING_SIGNATURES and READY_FOR_APPROVAL controls cleanly", async () => {
    const onOpenSignModal = jest.fn();
    const onOpenApproveModal = jest.fn();
    const onRequestSignatures = jest.fn();

    const pending = await render(
      <MinutesTab
        meeting={makeMeeting({ status: "PENDING_SIGNATURES" })}
        canManage
        isLocked
        onReload={jest.fn(async () => undefined)}
        canRequestSignatures
        onRequestSignatures={onRequestSignatures}
        isEligibleSigner
        hasUserSigned={false}
        signedCount={1}
        requiredSignersCount={2}
        onOpenSignModal={onOpenSignModal}
      />
    );

    expect(pending.getByText("Signature Collection in Progress")).toBeTruthy();
    expect(
      pending.getByText("1 of 2 participant signature(s) collected")
    ).toBeTruthy();

    await fireEvent.press(pending.getByText("Affix Signature"));
    expect(onOpenSignModal).toHaveBeenCalledTimes(1);

    await fireEvent.press(pending.getByText("Resend Signatures"));
    expect(onRequestSignatures).toHaveBeenCalledTimes(1);

    const ready = await render(
      <MinutesTab
        meeting={makeMeeting({ status: "READY_FOR_APPROVAL" })}
        canManage={false}
        isLocked
        onReload={jest.fn(async () => undefined)}
        hasUserSigned
        onOpenSignModal={onOpenSignModal}
        canApprove
        onOpenApproveModal={onOpenApproveModal}
      />
    );

    expect(ready.getByText("All Required Signatures Collected")).toBeTruthy();
    expect(ready.getByText("View My Signature")).toBeTruthy();
    await fireEvent.press(ready.getByText("Approve Meeting"));
    expect(onOpenApproveModal).toHaveBeenCalledTimes(1);
  });
});
