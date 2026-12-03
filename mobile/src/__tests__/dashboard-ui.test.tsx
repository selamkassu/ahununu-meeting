/// <reference types="jest" />

import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

const mockRouterPush = jest.fn((..._args: any[]) => undefined);
const mockRefreshNotifs = jest.fn(async (..._args: any[]) => undefined);
const mockRefetch = jest.fn(async (..._args: any[]) => undefined);

let mockDashboardResponse: any = null;
let mockNotificationsList: any[] = [];
let mockPendingApprovalsCount = 0;
let mockHasPermissionImpl: (p: string) => boolean = (p) => p === "dashboard:view";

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

jest.mock("expo-router", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Tabs = Object.assign(
    ({ screenOptions, children }: any) =>
      React.createElement(
        View,
        { testID: "mock-tabs-navigator", screenOptions },
        typeof screenOptions?.headerRight === "function"
          ? screenOptions.headerRight()
          : null,
        children
      ),
    {
      Screen: ({ name, options }: any) =>
        React.createElement(
          View,
          { testID: `mock-tab-screen-${name}`, options },
          typeof options?.tabBarIcon === "function"
            ? options.tabBarIcon({ color: "#0B7A6B", size: 21, focused: true })
            : null
        ),
    }
  );
  return {
    Tabs,
    router: {
      push: (...args: any[]) => mockRouterPush(...args),
      replace: jest.fn(),
      back: jest.fn(),
    },
  };
});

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

jest.mock("react-native-gifted-charts", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    BarChart: (props: any) => React.createElement(View, { testID: "mock-bar-chart", ...props }),
    PieChart: (props: any) => React.createElement(View, { testID: "mock-pie-chart", ...props }),
  };
});

jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: mockDashboardResponse,
    isLoading: false,
    isRefetching: false,
    error: null,
    refetch: (...args: any[]) => mockRefetch(...args),
  }),
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u-1", name: "Senait Kassu", avatarColor: "#0B7A6B" },
    hasPermission: (p: string) => mockHasPermissionImpl(p),
  }),
}));

jest.mock("../context/NotificationContext", () => ({
  useNotifications: () => ({
    notifications: mockNotificationsList,
    unreadCount: mockNotificationsList.filter((n) => !n.isRead).length,
    pendingApprovalsCount: mockPendingApprovalsCount,
    refresh: (...args: any[]) => mockRefreshNotifs(...args),
  }),
}));

jest.mock("../api/dashboard.api", () => ({
  dashboardApi: {
    getStats: jest.fn(),
  },
}));

import { CalendarDays } from "lucide-react-native";
import TabsLayout from "../app/(app)/(tabs)/_layout";
import DashboardTab from "../app/(app)/(tabs)/index";
import { AccountabilityCardList } from "../components/dashboard/AccountabilityCardList";
import { StatCard } from "../components/dashboard/StatCard";
import type { ActionItem, DashboardResponse, Notification } from "../types";

const sampleStats: DashboardResponse = {
  cards: {
    totalMeetings: 52,
    todaysMeetings: 1,
    upcomingMeetings: 4,
    completedMeetings: 41,
    pendingActionItems: 32,
    overdueActionItems: 31,
    completedActionItems: 12,
    pendingDecisions: 26,
  },
  charts: {
    monthlyMeetings: [{ month: "Nov", count: 8, completed: 7 }],
    actionItemStatus: [
      { status: "PENDING", count: 20 },
      { status: "IN_PROGRESS", count: 12 },
    ],
    departmentPerformance: [
      { department: "Operations", total: 10, completed: 8, overdue: 1, completionRate: 80 },
    ],
    meetingCompletionRate: 79,
  },
  accountability: [],
};

const sampleNotifs: Notification[] = [
  {
    id: "n-1",
    userId: "u-1",
    meetingId: "mtg-67",
    type: "MEETING_SIGN_REQUEST",
    title: "Signature Required",
    message: "Your digital signature is required for Q3 Infrastructure Planning",
    link: "/meetings/mtg-67?tab=minutes",
    isRead: false,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: "n-2",
    userId: "u-1",
    meetingId: "mtg-68",
    type: "MEETING_SIGN_REQUEST",
    title: "Signature Required",
    message: "Please sign Executive Review",
    link: "/meetings/mtg-68?tab=minutes",
    isRead: false,
    createdAt: "2026-12-01T09:00:00.000Z",
  },
];

describe("Dashboard StatCard 3-row KPI and layout UI", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDashboardResponse = sampleStats;
    mockNotificationsList = sampleNotifs;
    mockPendingApprovalsCount = 0;
    mockHasPermissionImpl = (p) => p === "dashboard:view";
  });

  it("renders full-width single-line title, middle value+36x36 icon row, and caption row", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => { });
    const onPress = jest.fn();

    const { getByTestId, getByText } = await render(
      <StatCard
        label="Pending Action Items"
        value={32}
        icon={CalendarDays}
        tone="warning"
        hint="Awaiting delivery"
        onPress={onPress}
        accessibilityLabel="Pending Action Items count"
        accessibilityHint="Opens actions"
        testID="stat-pending-actions"
      />
    );

    const cardTrigger = getByTestId("stat-pending-actions");
    const containerStyle = StyleSheet.flatten(cardTrigger.props.style);
    expect(containerStyle).toMatchObject({
      flex: 1,
      flexDirection: "column",
      justifyContent: "space-between",
      paddingHorizontal: 13,
      paddingVertical: 12,
    });
    expect(cardTrigger.props.accessibilityRole).toBe("button");
    expect(cardTrigger.props.accessibilityLabel).toBe("Pending Action Items count");
    expect(cardTrigger.props.accessibilityHint).toBe("Opens actions");

    const labelEl = getByText("Pending Action Items");
    expect(labelEl.props.numberOfLines).toBe(1);
    expect(labelEl.props.adjustsFontSizeToFit).toBe(true);
    expect(labelEl.props.minimumFontScale).toBe(0.88);
    expect(StyleSheet.flatten(labelEl.props.style)).toMatchObject({
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: -0.25,
    });

    const valueEl = getByText("32");
    expect(StyleSheet.flatten(valueEl.props.style)).toMatchObject({
      fontSize: 27,
      lineHeight: 31,
      fontVariant: ["tabular-nums"],
    });

    const middleRowStyle = StyleSheet.flatten(valueEl.parent?.props.style);
    expect(middleRowStyle).toMatchObject({
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginVertical: 6,
    });

    const iconEl = getByTestId("icon-CalendarDays");
    const iconBoxStyle = StyleSheet.flatten(iconEl.parent?.props.style);
    expect(iconBoxStyle).toMatchObject({
      width: 36,
      height: 36,
      borderRadius: 10,
      flexShrink: 0,
    });

    const hintEl = getByText("Awaiting delivery");
    expect(hintEl.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(hintEl.props.style)).toMatchObject({
      fontSize: 11.5,
      lineHeight: 15,
    });

    await fireEvent.press(cardTrigger);
    expect(onPress).toHaveBeenCalledTimes(1);

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("renders all 8 KPI StatCards with AlertCircle icon and unclipped signature banner copy", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => { });

    const { getByText, getByTestId } = await render(<DashboardTab />);

    for (const title of [
      "Total Meetings",
      "Today's Meetings",
      "Upcoming Meetings",
      "Completed Meetings",
      "Pending Action Items",
      "Overdue Action Items",
      "Completed Tasks",
      "Pending Decisions",
    ]) {
      const el = getByText(title);
      expect(el).toBeTruthy();
      expect(el.props.numberOfLines).toBe(1);
    }

    expect(getByTestId("icon-AlertCircle")).toBeTruthy();
    expect(getByText("2 Signature Requests Pending")).toBeTruthy();
    expect(getByText("Your signature is required")).toBeTruthy();
    await fireEvent.press(getByText("Sign"));
    expect(mockRouterPush).toHaveBeenCalledWith("/(app)/meetings/mtg-67?tab=minutes");

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("renders crimson caption on danger KPI cards and paired Scheduled/Completed Monthly Meetings bars", async () => {
    const { getAllByText, getByText, getByTestId } = await render(
      <DashboardTab />
    );

    const requiresAttention = getAllByText("Requires attention")[0];
    expect(StyleSheet.flatten(requiresAttention.props.style)).toMatchObject({
      color: "#B3392F",
    });

    const chartEl = getByTestId("mock-bar-chart");
    expect(chartEl.props.showLine).toBeUndefined();
    expect(chartEl.props.data).toHaveLength(sampleStats.charts.monthlyMeetings.length * 2);
    expect(chartEl.props.data[0].frontColor).toBe("#0B7A6B");
    expect(chartEl.props.data[1].frontColor).toBe("#F2B04A");
    expect(getByText("Scheduled")).toBeTruthy();
  });

  it("configures bottom tab icons (LayoutGrid, Users, ListChecks, Calendar, Menu) and header bell pill", async () => {
    mockPendingApprovalsCount = 0;
    mockHasPermissionImpl = () => true;
    const { getByTestId, getByLabelText, rerender } = await render(<TabsLayout />);

    expect(getByTestId("icon-LayoutGrid")).toBeTruthy();
    expect(getByTestId("icon-Users")).toBeTruthy();
    expect(getByTestId("icon-ListChecks")).toBeTruthy();
    expect(getByTestId("icon-Calendar")).toBeTruthy();
    expect(getByTestId("icon-Menu")).toBeTruthy();

    const moreScreen = getByTestId("mock-tab-screen-more");
    expect(moreScreen.props.options.tabBarBadge).toBeUndefined();

    const nav = getByTestId("mock-tabs-navigator");
    expect(nav.props.screenOptions.tabBarActiveTintColor).toBe("#0B7A6B");
    expect(nav.props.screenOptions.headerTitleAlign).toBe("left");
    expect(nav.props.screenOptions.headerTitleStyle).toMatchObject({ fontSize: 22 });
    expect(nav.props.screenOptions.headerRightContainerStyle).toMatchObject({
      overflow: "visible",
      justifyContent: "flex-end",
      alignItems: "center",
      paddingRight: 0,
    });
    const notificationsBtn = getByLabelText("Notifications");
    expect(StyleSheet.flatten(notificationsBtn.props.style)).toMatchObject({
      backgroundColor: "#F6F4EE",
      borderRadius: 18,
      overflow: "visible",
    });
    expect(StyleSheet.flatten(notificationsBtn.parent?.props.style)).toMatchObject({
      gap: 10,
      marginRight: 16,
      paddingRight: 0,
    });

    mockPendingApprovalsCount = 3;
    await rerender(<TabsLayout />);
    expect(getByTestId("mock-tab-screen-more").props.options.tabBarBadge).toBe(3);
  });

  it("renders redesigned Accountability cards directly on Dashboard canvas with overdue styling and tap navigation", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => { });
    const items: ActionItem[] = [
      {
        id: "act-1",
        code: "ACT-2026-0011",
        meetingId: "mtg-6",
        title: "Follow up on client SLA renewal",
        description: "Hidden on accountability cards",
        assignedTo: {
          id: "u-fa",
          name: "Firehiwot Abebe",
          avatarColor: "#0B7A6B",
        },
        department: { id: "d-1", name: "Operations" },
        meeting: { id: "mtg-6", title: "SLA Sync", code: "MTG-2026-0006" },
        priority: "HIGH",
        status: "PENDING",
        progressPercent: 100,
        deadline: "2020-01-15T12:00:00.000Z",
        overdue: true,
      },
      {
        id: "act-2",
        code: "ACT-2026-0016",
        meetingId: "mtg-9",
        title: "Confirm depot gate schedule",
        assignedTo: {
          id: "u-ra",
          name: "Rahel Assefa",
          avatarColor: "#08493F",
        },
        department: { id: "d-1", name: "Operations" },
        meeting: { id: "mtg-9", title: "Depot Sync", code: "MTG-2026-0009" },
        priority: "MEDIUM",
        status: "IN_PROGRESS",
        progressPercent: 40,
        deadline: "2099-12-20T12:00:00.000Z",
        overdue: false,
      },
    ];
    mockDashboardResponse = { ...sampleStats, accountability: items };

    const { getAllByText, getByText, queryByText } = await render(<DashboardTab />);

    // Heading sits directly on canvas without outer white box border
    const sectionHeading = getByText("Action & Accountability");
    const sectionParentStyle = StyleSheet.flatten(sectionHeading.parent?.parent?.props.style);
    expect(sectionParentStyle?.backgroundColor).toBeUndefined();

    // Top row pills, title, indented meeting code, owner first name, progress %
    expect(getByText("ACT-2026-0011")).toBeTruthy();
    expect(getByText("HIGH")).toBeTruthy();
    expect(getAllByText("PENDING").length).toBeGreaterThanOrEqual(2);
    expect(getByText("Follow up on client SLA renewal")).toBeTruthy();
    expect(queryByText("Hidden on accountability cards")).toBeNull();
    expect(getByText("MTG-2026-0006")).toBeTruthy();
    expect(getByText("100%")).toBeTruthy();
    expect(getByText("Firehiwot")).toBeTruthy();
    expect(getAllByText("IN PROGRESS").length).toBeGreaterThanOrEqual(2);

    // Overdue card uses #FFF6F4 background & #F4D7D2 full border and navigates cleanly
    const titleEl = getByText("Follow up on client SLA renewal");
    const cardPressable = titleEl.parent?.parent?.parent;
    expect(cardPressable).toBeTruthy();
    expect(StyleSheet.flatten(cardPressable?.props.style)).toMatchObject({
      backgroundColor: "#FFF6F4",
      borderColor: "#F4D7D2",
      borderRadius: 16,
    });
    await fireEvent.press(cardPressable as any);
    expect(mockRouterPush).toHaveBeenCalledWith("/(app)/action-items/act-1");

    // Inset prop preserves padding when used standalone inside a Card (action-items.tsx)
    const { getByText: getStandaloneText } = await render(
      <AccountabilityCardList items={[items[1]]} />
    );
    expect(getStandaloneText("Rahel")).toBeTruthy();

    const textNodeErrors = errorSpy.mock.calls.filter((c) =>
      String(c[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });
});

