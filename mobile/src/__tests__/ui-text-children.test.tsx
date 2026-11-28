/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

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

import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SearchableUserSheet } from "../components/ui/SearchableUserSheet";

describe("UI text child wrapping", () => {
  it("wraps mixed primitive children inside <Text> in Button and Badge without errors", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const count = 3;

    const btn = await render(<Button>Done ({count})</Button>);
    expect(btn.getByText("Done (3)")).toBeTruthy();

    const badge = await render(<Badge tone="neutral">{count} users</Badge>);
    expect(badge.getByText("3 users")).toBeTruthy();

    const textNodeErrors = errorSpy.mock.calls.filter((call) =>
      String(call[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("renders SearchableUserSheet in multi mode and confirms selection cleanly", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const onConfirm = jest.fn();
    const onClose = jest.fn();

    const { getByText } = await render(
      <SearchableUserSheet
        open
        mode="multi"
        title="Invite Participants"
        selectedIds={["u-1"]}
        onConfirm={onConfirm}
        onClose={onClose}
        users={[
          {
            id: "u-1",
            name: "Senait Kassu",
            email: "selamkassu692@gmail.com",
            avatarColor: "#0B7A6B",
          },
          {
            id: "u-2",
            name: "Abebe Kebede",
            email: "abebe@ahununulogistics.com",
            avatarColor: "#2563EB",
          },
        ]}
      />
    );

    expect(getByText("Done (1)")).toBeTruthy();
    await fireEvent.press(getByText("Abebe Kebede"));

    await waitFor(() => {
      expect(getByText("Done (2)")).toBeTruthy();
    });

    await fireEvent.press(getByText("Done (2)"));
    expect(onConfirm).toHaveBeenCalledWith(["u-1", "u-2"]);
    expect(onClose).toHaveBeenCalled();

    const textNodeErrors = errorSpy.mock.calls.filter((call) =>
      String(call[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });
});
