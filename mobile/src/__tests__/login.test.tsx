/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockLogin = jest.fn();
const mockRegister = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockShowToast = jest.fn();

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

jest.mock("../components/ui/Logo", () => ({
  Logo: () => null,
}));

jest.mock("../components/auth/GoogleAuthButton", () => ({
  GoogleAuthButton: () => null,
}));

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

jest.mock("../api/auth.api", () => ({
  authApi: {
    getPublicDepartments: jest.fn(async () => [
      { id: "dept-1", name: "Operations", code: "OPS" },
    ]),
    forgotPassword: jest.fn(async () => ({ message: "Reset sent" })),
  },
}));

let mockHasPermissionImpl: (p: string) => boolean = (p: string) =>
  p === "dashboard:view";

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    login: mockLogin,
    register: mockRegister,
    hasPermission: (p: string) => mockHasPermissionImpl(p),
  }),
}));

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

import LoginScreen from "../app/(auth)/login";

describe("LoginScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasPermissionImpl = (p: string) => p === "dashboard:view";
  });

  it("validates empty credentials before calling login()", async () => {
    const { getAllByText, getByText } = await render(<LoginScreen />);
    const signInButtons = getAllByText("Sign In");
    await fireEvent.press(signInButtons[signInButtons.length - 1]);

    await waitFor(() => {
      expect(getByText("Enter your work email/username and password.")).toBeTruthy();
    });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it("submits valid credentials and navigates to dashboard", async () => {
    mockLogin.mockResolvedValueOnce(undefined);
    const { getByPlaceholderText, getAllByText } = await render(<LoginScreen />);

    await fireEvent.changeText(
      getByPlaceholderText("name@ahununulogistics.com"),
      "admin@ahununulogistics.com"
    );
    await fireEvent.changeText(getByPlaceholderText("Enter your password"), "Ahununu@123");

    const signInButtons = getAllByText("Sign In");
    await fireEvent.press(signInButtons[signInButtons.length - 1]);

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith(
        "admin@ahununulogistics.com",
        "Ahununu@123"
      );
      expect(mockReplace).toHaveBeenCalledWith("/(app)/(tabs)");
    });
  });

  it("handles sign-up pending admin approval flow", async () => {
    mockRegister.mockResolvedValueOnce({
      isPending: true,
      message: "Your registration is pending administrator approval.",
    });
    const { getByText, getByPlaceholderText } = await render(<LoginScreen />);

    await fireEvent.press(getByText("Sign Up"));

    await fireEvent.changeText(getByPlaceholderText("e.g. Abebe Kebede"), "Abebe Kebede");
    await fireEvent.changeText(
      getByPlaceholderText("name@ahununulogistics.com"),
      "abebe@ahununulogistics.com"
    );
    await fireEvent.changeText(getByPlaceholderText("Create a secure password"), "Secret@123");
    await fireEvent.press(getByText("Create Account"));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        name: "Abebe Kebede",
        email: "abebe@ahununulogistics.com",
        password: "Secret@123",
        departmentId: undefined,
        jobTitle: undefined,
      });
      expect(getByText("Registration Submitted")).toBeTruthy();
      expect(getByText("Your registration is pending administrator approval.")).toBeTruthy();
    });
  });

  it("routes directly using returned user permissions instead of stale pre-login closure", async () => {
    mockHasPermissionImpl = () => false;
    mockLogin.mockResolvedValueOnce({
      id: "u-part",
      name: "Senait Kassu",
      email: "selamkassu692@gmail.com",
      avatarColor: "#0B7A6B",
      isActive: true,
      roleId: "r-part",
      departmentId: "d-log",
      role: {
        id: "r-part",
        name: "Participant",
        code: "PARTICIPANT",
        isSystem: true,
        permissions: ["meetings:view:own", "action_items:view:own", "dashboard:view"],
      },
    });

    const { getByPlaceholderText, getAllByText } = await render(<LoginScreen />);
    await fireEvent.changeText(
      getByPlaceholderText("name@ahununulogistics.com"),
      "selamkassu692@gmail.com"
    );
    await fireEvent.changeText(getByPlaceholderText("Enter your password"), "Secret@123");

    const signInButtons = getAllByText("Sign In");
    await fireEvent.press(signInButtons[signInButtons.length - 1]);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(app)/(tabs)");
    });
  });

  it("renders redesigned pine hero with lime accent and curved cream sheet fields", async () => {
    const { getByText, getByPlaceholderText, getByLabelText, queryByText } = await render(
      <LoginScreen />
    );

    const brandText = getByText("Ahununu Logistics");
    expect(brandText).toBeTruthy();
    expect(brandText.props.style).toEqual(
      expect.objectContaining({ color: "#AED580" })
    );

    const dotText = getByText(".");
    expect(dotText.props.style).toEqual(
      expect.objectContaining({ color: "#AED580" })
    );

    expect(getByLabelText("Meetings that end in decisions.")).toBeTruthy();
    expect(getByText("Work email")).toBeTruthy();
    expect(getByText("Password")).toBeTruthy();
    expect(getByText("Forgot password?")).toBeTruthy();
    expect(getByText("or")).toBeTruthy();
    expect(getByText("Have a reset token?")).toBeTruthy();
    expect(getByText("Server URL")).toBeTruthy();

    // Password eye toggle switches secureTextEntry state
    const passwordInput = getByPlaceholderText("Enter your password");
    expect(passwordInput.props.secureTextEntry).toBe(true);
    await fireEvent.press(getByLabelText("Show password"));
    expect(getByPlaceholderText("Enter your password").props.secureTextEntry).toBe(false);
    await fireEvent.press(getByLabelText("Hide password"));
    expect(getByPlaceholderText("Enter your password").props.secureTextEntry).toBe(true);

    // Switching to Sign Up and returning preserves quiet sheet flow
    await fireEvent.press(getByText("Sign Up"));
    expect(getByText("Create your account")).toBeTruthy();
    await fireEvent.press(getByText("Back to Sign In"));
    expect(queryByText("Create your account")).toBeNull();
  });
});
