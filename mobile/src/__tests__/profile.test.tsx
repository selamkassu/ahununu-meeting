/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockUpdateUser = jest.fn();
const mockRefreshUser = jest.fn();
const mockLogout = jest.fn();
const mockToggleBiometric = jest.fn(async () => true);
const mockConfirm = jest.fn(async () => true);
const mockUpdateProfile = jest.fn();
const mockChangePassword = jest.fn();

const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  router: {
    replace: (...args: any[]) => mockReplace(...args),
    push: (...args: any[]) => mockPush(...args),
  },
}));

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));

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

jest.mock("../components/ui/ConfirmDialog", () => ({
  useAlert: () => ({ alert: jest.fn(), confirm: mockConfirm }),
}));

jest.mock("../api/auth.api", () => ({
  authApi: {
    updateProfile: (...args: any[]) => mockUpdateProfile(...args),
    changePassword: (...args: any[]) => mockChangePassword(...args),
  },
}));

const baseUser = {
  id: "u-1",
  name: "Selam Kasu",
  email: "selam@ahununulogistics.com",
  phone: "+251 91 123 4567",
  jobTitle: "Operations Coordinator",
  avatarColor: "#0B7A6B",
  isActive: true,
  status: "ACTIVE" as const,
  departmentId: "d-1",
  department: {
    id: "d-1",
    name: "Operations",
    code: "OPS",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  roleId: "r-1",
  role: {
    id: "r-1",
    name: "Coordinator",
    code: "COORDINATOR",
    isSystem: false,
    permissions: ["dashboard:view", "meetings:view:dept"],
  },
};

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: baseUser,
    updateUser: mockUpdateUser,
    refreshUser: mockRefreshUser,
    logout: mockLogout,
    biometricAvailable: true,
    biometricEnabled: false,
    toggleBiometric: mockToggleBiometric,
  }),
}));

import ProfileScreen from "../app/(app)/profile";

describe("ProfileScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("saves updated profile details and refreshes local user state", async () => {
    const updated = { ...baseUser, name: "Selamawit Kasu", jobTitle: "Senior Manager" };
    mockUpdateProfile.mockResolvedValueOnce({
      user: updated,
      message: "Personal details updated successfully.",
    });

    const { getByPlaceholderText, getByText } = await render(<ProfileScreen />);

    await fireEvent.changeText(getByPlaceholderText("e.g. Selam Kasu"), "Selamawit Kasu");
    await fireEvent.changeText(getByPlaceholderText("e.g. Operations Coordinator"), "Senior Manager");
    await fireEvent.press(getByText("Save Details"));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        name: "Selamawit Kasu",
        phone: "+251 91 123 4567",
        jobTitle: "Senior Manager",
        avatarColor: "#0B7A6B",
      });
      expect(mockUpdateUser).toHaveBeenCalledWith(updated);
      expect(getByText("Personal details updated successfully.")).toBeTruthy();
    });
  });

  it("blocks password submission when new passwords mismatch", async () => {
    const { getByPlaceholderText, getByText } = await render(<ProfileScreen />);

    await fireEvent.changeText(getByPlaceholderText("Enter current password"), "OldPass@1");
    await fireEvent.changeText(getByPlaceholderText("Enter new password"), "NewPass@123");
    await fireEvent.changeText(getByPlaceholderText("Repeat new password"), "Different@123");
    await fireEvent.press(getByText("Update Password"));

    await waitFor(() => {
      expect(getByText("New passwords do not match.")).toBeTruthy();
    });
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it("renders bottom portal tabs and navigates to Dashboard and Meetings", async () => {
    const { getByText } = await render(<ProfileScreen />);

    await fireEvent.press(getByText("Dashboard"));
    expect(mockReplace).toHaveBeenCalledWith("/(app)/(tabs)");

    await fireEvent.press(getByText("Meetings"));
    expect(mockReplace).toHaveBeenCalledWith("/(app)/(tabs)/meetings");
  });
});
