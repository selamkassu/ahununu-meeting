/// <reference types="jest" />

import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

const mockRouterPush = jest.fn((..._args: any[]) => undefined);
const mockRefetch = jest.fn(async (..._args: any[]) => undefined);

let mockMeetings: any[] = [];
let mockDepartments: any[] = [];
let mockCanCreate = true;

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
  router: {
    push: (...args: any[]) => mockRouterPush(...args),
    replace: jest.fn(),
    back: jest.fn(),
  },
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
      get: (_target, prop) => (props: any) =>
        React.createElement(View, { testID: `icon-${String(prop)}`, ...props }),
    }
  );
});

jest.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    if (queryKey[0] === "departments") {
      return {
        data: mockDepartments,
        isLoading: false,
        isRefetching: false,
        refetch: jest.fn(),
      };
    }
    return {
      data: mockMeetings,
      isLoading: false,
      isRefetching: false,
      refetch: (...args: any[]) => mockRefetch(...args),
    };
  },
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u-1", name: "Dawit Bekele", avatarColor: "#1F3A5F" },
    hasPermission: (perm: string) =>
      perm === "meetings:view" || (perm === "meetings:create" && mockCanCreate),
  }),
}));

jest.mock("../api/admin.api", () => ({
  adminApi: {
    listDepartments: jest.fn(async () => []),
  },
}));

jest.mock("../api/meetings.api", () => ({
  meetingsApi: {
    list: jest.fn(async () => []),
  },
}));

import MeetingsTab from "../app/(app)/(tabs)/meetings";
import type { MeetingListItem } from "../types";

const sampleMeetings: MeetingListItem[] = [
  {
    id: "mtg-69",
    code: "MTG-2026-0069",
    title: "Weekly operations review",
    date: "2026-11-30T00:00:00.000Z",
    startTime: "10:50",
    endTime: "11:00",
    location: "HQ",
    priority: "HIGH",
    status: "READY_FOR_APPROVAL",
    organizer: { id: "u-sk", name: "Selam Kassu", avatarColor: "#132E52" },
    department: { id: "d-ops", name: "Operations" },
    _count: { participants: 2, actionItems: 1, agendaItems: 2 },
  },
  {
    id: "mtg-68",
    code: "MTG-2026-0068",
    title: "Fleet maintenance planning",
    date: "2026-11-28T00:00:00.000Z",
    startTime: "10:00",
    endTime: "11:00",
    location: "HQ",
    priority: "MEDIUM",
    status: "SCHEDULED",
    organizer: { id: "u-sk", name: "Selam Kassu", avatarColor: "#132E52" },
    department: { id: "d-ops", name: "Operations" },
    _count: { participants: 2, actionItems: 0, agendaItems: 1 },
  },
];

describe("MeetingsTab UI redesign", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMeetings = sampleMeetings;
    mockDepartments = [{ id: "d-cs", name: "Customer Service", code: "CS" }];
    mockCanCreate = true;
  });

  it("renders warm cream search/filters, ChevronDown dept filter, #0B7A6B + New, and conditional Reset", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const { getByPlaceholderText, getByText, queryByText, getByLabelText, getByTestId } =
      await render(<MeetingsTab />);

    expect(getByPlaceholderText("Search title, code, organizer")).toBeTruthy();
    expect(queryByText("Reset")).toBeNull();

    const newBtn = getByLabelText("New Meeting");
    expect(StyleSheet.flatten(newBtn.props.style)).toMatchObject({
      backgroundColor: "#0B7A6B",
      height: 44,
      borderRadius: 12,
    });
    await fireEvent.press(newBtn);
    expect(mockRouterPush).toHaveBeenCalledWith("/(app)/meetings/create");

    expect(getByText("All Departments")).toBeTruthy();
    expect(getByTestId("icon-ChevronDown")).toBeTruthy();
    const allChipText = getByText("All");
    expect(StyleSheet.flatten(allChipText.parent?.props.style)).toMatchObject({
      backgroundColor: "#08493F",
      borderRadius: 9999,
    });
    expect(getByText("Scheduled")).toBeTruthy();
    expect(getByText("In progress")).toBeTruthy();
    expect(getByText("Pending signatures")).toBeTruthy();

    // Selecting a filter shows red Reset and resets back cleanly
    await fireEvent.press(getByText("Scheduled"));
    const resetText = getByText("Reset");
    expect(StyleSheet.flatten(resetText.props.style)).toMatchObject({
      color: "#B3392F",
    });
    await fireEvent.press(resetText);
    expect(queryByText("Reset")).toBeNull();

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("renders month section headers, left date tiles, two-line organizer footer, and dot priority indicators", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const { getAllByText, getByText, queryByTestId } = await render(<MeetingsTab />);

    // Month section header
    expect(getByText("NOVEMBER 2026")).toBeTruthy();

    // Status pills & codes
    expect(getByText("READY FOR APPROVAL")).toBeTruthy();
    expect(getByText("MTG-2026-0069")).toBeTruthy();
    expect(getByText("SCHEDULED")).toBeTruthy();
    expect(getByText("MTG-2026-0068")).toBeTruthy();

    // Date tile (NOV 30 / NOV 28)
    expect(getAllByText("NOV")).toHaveLength(2);
    const day30 = getByText("30");
    expect(day30).toBeTruthy();
    expect(StyleSheet.flatten(day30.parent?.props.style)).toMatchObject({
      backgroundColor: "#EAF4F1",
      borderRadius: 12,
    });
    expect(getByText("28")).toBeTruthy();

    // Details & Weekday/Time
    expect(getByText("Weekly operations review")).toBeTruthy();
    expect(getByText("Mon · 10:50 – 11:00")).toBeTruthy();
    expect(getByText("Sat · 10:00 – 11:00")).toBeTruthy();
    expect(getAllByText("HQ")).toHaveLength(2);

    // Two-line organizer footer & dot-style priority labels (title-cased)
    expect(getAllByText("Selam Kassu")).toHaveLength(2);
    expect(getAllByText("Organizer")).toHaveLength(2);
    const highLabel = getByText("High");
    expect(highLabel).toBeTruthy();
    const highDotStyle = StyleSheet.flatten(highLabel.parent?.children?.[0] && (highLabel.parent as any).props.style);
    expect(highDotStyle).toMatchObject({ flexDirection: "row", alignItems: "center" });
    expect(getByText("Medium")).toBeTruthy();
    expect(getAllByText("2")).toHaveLength(2);
    expect(queryByTestId("icon-Pencil")).toBeNull();

    await fireEvent.press(getByText("Weekly operations review"));
    expect(mockRouterPush).toHaveBeenCalledWith("/(app)/meetings/mtg-69");

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("renders full-width amber Force approved banner directly above footer only when forceApproved is true", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockMeetings = [
      {
        id: "mtg-62",
        code: "MTG-2026-0062",
        title: "Corporate Client (Trimark) Handover & Dispatch Review",
        date: "2026-11-10T00:00:00.000Z",
        startTime: "11:30",
        endTime: "11:45",
        location: "HQ",
        priority: "MEDIUM",
        status: "IN_PROGRESS",
        forceApproved: true,
        organizer: { id: "u-sk", name: "Selam Kassu", avatarColor: "#132E52" },
        department: { id: "d-ops", name: "Operations" },
        _count: { participants: 3, actionItems: 0, agendaItems: 1 },
      },
      {
        ...sampleMeetings[1],
        forceApproved: false,
      },
    ];

    const { getAllByText, getByTestId, queryByTestId, queryByText } = await render(
      <MeetingsTab />
    );

    const banner = getByTestId("force-approved-banner-mtg-62");
    expect(banner).toBeTruthy();
    expect(StyleSheet.flatten(banner.props.style)).toMatchObject({
      backgroundColor: "#FFF6E5",
      borderTopWidth: 1,
      borderTopColor: "#F5E2BB",
      paddingHorizontal: 16,
    });
    expect(getAllByText("Force approved")).toHaveLength(2);
    expect(within(banner).getByText("Force approved")).toBeTruthy();
    expect(within(banner).getByText("Signatures bypassed")).toBeTruthy();
    expect(within(banner).getByTestId("icon-ShieldCheck")).toBeTruthy();
    expect(queryByText("FORCE APPROVED")).toBeNull();
    expect(queryByTestId("force-approved-banner-mtg-68")).toBeNull();

    // Verify banner sits directly between cardMain and cardFooter inside card
    const rawChildren = (banner.parent as any)?.props?.children || [];
    const cardSections = (
      Array.isArray(rawChildren[0]) ? rawChildren[0] : rawChildren
    ).filter(Boolean);
    expect(cardSections).toHaveLength(3);
    expect(cardSections[1]?.props?.testID).toBe("force-approved-banner-mtg-62");

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });
});
