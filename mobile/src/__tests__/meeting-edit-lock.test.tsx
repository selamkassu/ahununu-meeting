/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockRouterBack = jest.fn();
const mockShowToast = jest.fn((..._args: any[]) => undefined);
const mockInvalidateQueries = jest.fn((..._args: any[]) => undefined);
const mockUpdateMeeting = jest.fn();

let mockCurrentUser: any = null;
let mockPerms: string[] = [];
let mockExistingMeeting: any = null;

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
    push: jest.fn(),
    replace: jest.fn(),
    back: (...args: any[]) => mockRouterBack(...args),
  },
  useLocalSearchParams: () => ({ id: "mtg-67" }),
}));

jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock("@react-native-community/datetimepicker", () => () => null);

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

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: (...args: any[]) => mockInvalidateQueries(...args),
  }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    if (queryKey[0] === "departments") {
      return {
        data: [{ id: "d-it", name: "IT", code: "IT" }],
        isLoading: false,
        error: null,
      };
    }
    if (queryKey[0] === "users") {
      return { data: [], isLoading: false, error: null };
    }
    if (queryKey[0] === "meeting") {
      return {
        data: mockExistingMeeting,
        isLoading: false,
        error: null,
      };
    }
    return { data: undefined, isLoading: false, error: null };
  },
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    hasPermission: (perm: string) =>
      mockPerms.includes("ADMIN_OVERRIDE") || mockPerms.includes(perm),
  }),
}));

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

jest.mock("../api/admin.api", () => ({
  adminApi: {
    listDepartments: jest.fn(async () => []),
    listUsers: jest.fn(async () => []),
  },
}));

jest.mock("../api/meetings.api", () => ({
  meetingsApi: {
    getById: jest.fn(),
    create: jest.fn(),
    update: (...args: any[]) => mockUpdateMeeting(...args),
  },
}));

import MeetingCreateOrEditScreen from "../app/(app)/meetings/create";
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
    permissions: ["meetings:edit:own"],
  },
};

function makeMeeting(overrides: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    id: "mtg-67",
    code: "MTG-2026-0067",
    title: "Q3 Infrastructure Planning",
    description: "Review infrastructure budget and schedule",
    date: "2099-11-30T00:00:00.000Z",
    startTime: "09:00",
    endTime: "10:30",
    location: "Boardroom A",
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

describe("MeetingCreateOrEditScreen started-meeting edit lock", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentUser = organizerUser;
    mockPerms = ["meetings:view", "meetings:edit:own"];
    mockExistingMeeting = makeMeeting();
  });

  it("blocks editing for non-ADMIN_OVERRIDE once meeting is IN_PROGRESS", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockExistingMeeting = makeMeeting({ status: "IN_PROGRESS" });

    const { getByDisplayValue, getByText, queryByText } = await render(
      <MeetingCreateOrEditScreen />
    );

    expect(getByText("Meeting Already Started")).toBeTruthy();
    expect(getByDisplayValue("Q3 Infrastructure Planning").props.editable).toBe(false);
    expect(queryByText("Save Meeting Changes")).toBeNull();

    await fireEvent.press(getByText("Go Back"));
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
    expect(mockUpdateMeeting).not.toHaveBeenCalled();

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("blocks editing for non-ADMIN_OVERRIDE when SCHEDULED startTime has already passed", async () => {
    mockExistingMeeting = makeMeeting({
      status: "SCHEDULED",
      date: "2020-01-01T00:00:00.000Z",
      startTime: "09:00",
      endTime: "10:00",
    });

    const { getByDisplayValue, getByText, queryByText } = await render(
      <MeetingCreateOrEditScreen />
    );

    expect(getByText("Meeting Already Started")).toBeTruthy();
    expect(getByDisplayValue("Q3 Infrastructure Planning").props.editable).toBe(false);
    expect(queryByText("Save Meeting Changes")).toBeNull();
    expect(mockUpdateMeeting).not.toHaveBeenCalled();
  });

  it("allows ADMIN_OVERRIDE to edit an unlocked IN_PROGRESS meeting", async () => {
    mockPerms = ["ADMIN_OVERRIDE"];
    mockExistingMeeting = makeMeeting({ status: "IN_PROGRESS" });
    mockUpdateMeeting.mockResolvedValue({
      ...mockExistingMeeting,
      title: "Updated In-Progress Title",
    });

    const { getByDisplayValue, getByText, queryByText } = await render(
      <MeetingCreateOrEditScreen />
    );

    expect(queryByText("Meeting Already Started")).toBeNull();
    const titleInput = getByDisplayValue("Q3 Infrastructure Planning");
    expect(titleInput.props.editable).toBe(true);

    await fireEvent.changeText(titleInput, "Updated In-Progress Title");
    await fireEvent.press(getByText("Save Meeting Changes"));

    await waitFor(() => {
      expect(mockUpdateMeeting).toHaveBeenCalledWith(
        "mtg-67",
        expect.objectContaining({
          title: "Updated In-Progress Title",
        })
      );
    });
  });

  it("blocks direct editing on formally locked meetings (even ADMIN_OVERRIDE) and instructs unlock", async () => {
    mockPerms = ["ADMIN_OVERRIDE"];
    mockExistingMeeting = makeMeeting({ status: "APPROVED" });

    const { getByDisplayValue, getByText, queryByText } = await render(
      <MeetingCreateOrEditScreen />
    );

    expect(getByText("Session Record Locked")).toBeTruthy();
    expect(getByText(/Unlock it from Meeting Details/)).toBeTruthy();
    expect(getByDisplayValue("Q3 Infrastructure Planning").props.editable).toBe(false);
    expect(queryByText("Save Meeting Changes")).toBeNull();
  });

  it("keeps Reschedule Meeting unlocked for POSTPONED meetings and clears postponementReason", async () => {
    mockPerms = ["ADMIN_OVERRIDE"];
    mockExistingMeeting = makeMeeting({
      status: "POSTPONED",
      postponementReason: "Room maintenance",
    });
    mockUpdateMeeting.mockResolvedValue({
      ...mockExistingMeeting,
      status: "SCHEDULED",
      postponementReason: null,
    });

    const { getByText, queryByText } = await render(<MeetingCreateOrEditScreen />);

    expect(queryByText("Meeting Already Started")).toBeNull();
    await fireEvent.press(getByText("Save Meeting Changes"));

    await waitFor(() => {
      expect(mockUpdateMeeting).toHaveBeenCalledWith(
        "mtg-67",
        expect.objectContaining({
          status: "SCHEDULED",
          postponementReason: null,
        })
      );
    });
  });

  it("blocks Save Meeting Changes in handleSubmit if wall-clock crosses startTime while open", async () => {
    const nowSpy = jest.spyOn(Date, "now");
    try {
      nowSpy.mockReturnValue(new Date(2099, 10, 30, 8, 30, 0, 0).getTime());
      mockExistingMeeting = makeMeeting({
        status: "SCHEDULED",
        date: "2099-11-30T00:00:00.000Z",
        startTime: "09:00",
        endTime: "10:00",
      });

      const { findAllByText, getByText, queryByText } = await render(
        <MeetingCreateOrEditScreen />
      );

      nowSpy.mockReturnValue(new Date(2099, 10, 30, 9, 5, 0, 0).getTime());
      await fireEvent.press(getByText("Save Meeting Changes"));

      const messages = await findAllByText(
        /only permitted before the meeting starts/i
      );
      expect(messages.length).toBeGreaterThanOrEqual(1);
      expect(getByText("Meeting Already Started")).toBeTruthy();
      expect(queryByText("Save Meeting Changes")).toBeNull();
      expect(mockUpdateMeeting).not.toHaveBeenCalled();
    } finally {
      nowSpy.mockRestore();
    }
  });
});
