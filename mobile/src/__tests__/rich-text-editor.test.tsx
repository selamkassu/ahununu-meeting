/// <reference types="jest" />

import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockShowToast = jest.fn();
const mockInjectJavaScript = jest.fn();
const mockUpsertMinutesSummary = jest.fn();
const mockPickUploadImage = jest.fn();
const mockPickUploadDocument = jest.fn();
const mockReadDataUrl = jest.fn();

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
  const WebView = React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      injectJavaScript: mockInjectJavaScript,
    }));
    return React.createElement(View, { testID: "mock-webview", ...props });
  });
  return { WebView };
});

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

jest.mock("../components/ui/ConfirmDialog", () => ({
  useAlert: () => ({ alert: jest.fn(), confirm: jest.fn(async () => true) }),
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "u-org",
      name: "Senait Kassu",
      email: "selamkassu692@gmail.com",
      avatarColor: "#0B7A6B",
    },
    hasPermission: (perm: string) =>
      perm === "minutes:create" || perm === "minutes:edit",
  }),
}));

jest.mock("../lib/files", () => ({
  buildDocumentFormData: jest.fn(),
  getDocumentViewUrl: jest.fn(),
  pickUploadDocument: (...args: any[]) => mockPickUploadDocument(...args),
  pickUploadImage: (...args: any[]) => mockPickUploadImage(...args),
  previewOrShareDocument: jest.fn(),
  shareDownloadedDocument: jest.fn(),
  shareDataUriAttachment: jest.fn(),
  readPickedFileAsDataUrl: (...args: any[]) => mockReadDataUrl(...args),
}));

jest.mock("../utils/exportReport", () => ({
  exportMeetingMinutesExcel: jest.fn(),
  exportMeetingMinutesPdf: jest.fn(),
}));

jest.mock("../api/actionItems.api", () => ({
  actionItemsApi: { updateStatus: jest.fn() },
}));

jest.mock("../api/meetings.api", () => ({
  meetingsApi: {
    upsertMinutesSummary: (...args: any[]) => mockUpsertMinutesSummary(...args),
    upsertAttendeeMinutes: jest.fn(),
  },
}));

import { RichTextEditor } from "../components/meetings/RichTextEditor";
import { MinutesTab } from "../components/meetings/MeetingDetailTabs";
import {
  buildAttachmentChipHtml,
  buildImageHtml,
  buildNativeEditorHtml,
  buildTableHtml,
  EMOJI_CATEGORIES,
  escapeHtmlAttr,
  formatLinkHref,
  isEditorHtmlEmpty,
  normalizeEditorHtml,
} from "../components/meetings/richTextShared";
import type { MeetingDetail } from "../types";

function makeMeeting(minutesContent?: string): MeetingDetail {
  return {
    id: "mtg-1",
    code: "MTG-2026-0099",
    title: "Weekly Operations Sync",
    date: "2026-11-30T00:00:00.000Z",
    startTime: "09:00",
    endTime: "10:00",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    organizer: { id: "u-org", name: "Senait Kassu", avatarColor: "#0B7A6B" },
    department: { id: "d-1", name: "Operations" },
    participants: [],
    agendaItems: [],
    minutes: minutesContent
      ? [
          {
            id: "min-1",
            meetingId: "mtg-1",
            type: "SUMMARY",
            content: minutesContent,
            recordedBy: { id: "u-org", name: "Senait Kassu" },
            createdAt: "2026-11-30T08:00:00.000Z",
          },
        ]
      : [],
    decisions: [],
    actionItems: [],
    documents: [],
    participantSignatures: [],
  };
}

describe("richTextShared web-compatible HTML helpers", () => {
  it("normalizes empty contentEditable artifacts and detects meaningful media embeds", () => {
    expect(normalizeEditorHtml("")).toBe("");
    expect(normalizeEditorHtml("<p><br></p>")).toBe("");
    expect(normalizeEditorHtml("<div><br></div>")).toBe("");
    expect(normalizeEditorHtml("<p>&nbsp;</p>")).toBe("");
    expect(isEditorHtmlEmpty("<p><br></p>")).toBe(true);
    expect(isEditorHtmlEmpty('<img src="https://example.com/a.png" alt="Chart" />')).toBe(
      false
    );
    expect(normalizeEditorHtml("<h2>Key Notes</h2><p>Done</p>")).toBe(
      "<h2>Key Notes</h2><p>Done</p>"
    );
  });

  it("escapes HTML attributes cleanly and builds matching table/image/attachment HTML", () => {
    expect(escapeHtmlAttr('a"b<c>')).toBe("a&quot;b&lt;c&gt;");
    expect(formatLinkHref("ahununu.com")).toBe("https://ahununu.com");
    expect(formatLinkHref("mailto:ops@ahununu.com")).toBe("mailto:ops@ahununu.com");

    const img = buildImageHtml('https://example.com/x.png', 'Chart "Q4"');
    expect(img).toContain('<img src="https://example.com/x.png"');
    expect(img).toContain('alt="Chart &quot;Q4&quot;"');

    const table = buildTableHtml(2, 3);
    expect(table).toContain("Header 1");
    expect(table).toContain("Header 3");
    expect(table).toContain("Data 2, 3");

    const chip = buildAttachmentChipHtml(
      "data:application/pdf;base64,AAA",
      "manifest.pdf",
      20480
    );
    expect(chip).toContain('download="manifest.pdf"');
    expect(chip).toContain("(20 KB)");
    expect(chip).toContain('contenteditable="false"');
  });

  it("includes all web formatting handlers inside native WebView document", () => {
    const html = buildNativeEditorHtml({
      initialHtml: "<p>Initial</p>",
      placeholder: "Write minutes...",
    });
    expect(html).toContain("window.toggleEditorBlock");
    expect(html).toContain("window.toggleInlineCodeCmd");
    expect(html).toContain("window.prepareLinkContext");
    expect(html).toContain("window.insertLinkCmd");
    expect(html).toContain("window.insertHtmlCmd");
    expect(html).toContain("EMOJI".length > 0 ? "rich-editor-content" : "");
    expect(EMOJI_CATEGORIES.length).toBe(3);
  });
});

describe("RichTextEditor component & MinutesTab integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpsertMinutesSummary.mockResolvedValue({
      id: "min-1",
      content: "<h2>Summary</h2>",
    });
  });

  it("renders all 7 web-matching toolbar actions, dispatches commands, and handles Link/Emoji/Table/Image/Attach modals without raw text node errors", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const onChange = jest.fn();

    const { getAllByText, getByLabelText, getByPlaceholderText, getByText } = await render(
      <RichTextEditor value="" onChange={onChange} />
    );

    const expectedButtons = [
      "Undo",
      "Redo",
      "Heading 1",
      "Heading 2",
      "Heading 3",
      "Bold",
      "Italic",
      "Underline",
      "Strikethrough",
      "Bulleted list",
      "Numbered list",
      "Blockquote",
      "Inline code",
      "Horizontal line",
      "Align Left",
      "Align Center",
      "Align Right",
      "Align Justify",
      "Insert link",
      "Insert Emoji",
      "Attach file",
      "Insert image",
      "Insert table",
    ];
    for (const label of expectedButtons) {
      expect(getByLabelText(label)).toBeTruthy();
    }

    await fireEvent.press(getByLabelText("Heading 1"));
    expect(mockInjectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining('window.toggleEditorBlock("h1")')
    );

    await fireEvent.press(getByLabelText("Bold"));
    expect(mockInjectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining('window.execEditorCmd("bold"')
    );

    await fireEvent.press(getByLabelText("Insert table"));
    expect(getByText("Create Table")).toBeTruthy();
    await fireEvent.press(getByText("Create Table"));
    expect(mockInjectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining("window.insertHtmlCmd")
    );

    await fireEvent.press(getByLabelText("Insert Emoji"));
    await fireEvent.press(getByLabelText("Emoji ✅"));
    expect(mockInjectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining('window.insertTextCmd("✅")')
    );

    await fireEvent.press(getByLabelText("Insert image"));
    await fireEvent.changeText(
      getByPlaceholderText("https://example.com/image.png"),
      "https://example.com/chart.png"
    );
    const insertImageMatches = getAllByText("Insert Image");
    await fireEvent.press(insertImageMatches[insertImageMatches.length - 1]);
    await waitFor(() => {
      expect(mockInjectJavaScript).toHaveBeenCalledWith(
        expect.stringContaining("https://example.com/chart.png")
      );
    });

    mockPickUploadDocument.mockResolvedValueOnce({
      uri: "file:///tmp/notes.pdf",
      name: "notes.pdf",
      type: "application/pdf",
      size: 4096,
    });
    mockReadDataUrl.mockResolvedValueOnce("data:application/pdf;base64,Zm9v");
    await fireEvent.press(getByLabelText("Attach file"));
    await waitFor(() => {
      expect(mockInjectJavaScript).toHaveBeenCalledWith(
        expect.stringContaining("notes.pdf")
      );
    });

    const textNodeErrors = errorSpy.mock.calls.filter((call) =>
      String(call[0] || "").includes("text node")
    );
    errorSpy.mockRestore();
    expect(textNodeErrors).toHaveLength(0);
  });

  it("supports inline Meeting Summary editing and displays recorded metadata in MinutesTab", async () => {
    const onReload = jest.fn(async () => undefined);
    const { getByText, getByTestId, rerender } = await render(
      <MinutesTab
        meeting={makeMeeting()}
        canManage
        isLocked={false}
        onReload={onReload}
      />
    );

    expect(getByText("No meeting summary recorded yet")).toBeTruthy();
    await fireEvent.press(getByText("Write Meeting Summary"));

    expect(getByText("Save Meeting Summary")).toBeTruthy();
    const wv = getByTestId("mock-webview");
    await fireEvent(wv, "onMessage", {
      nativeEvent: {
        data: JSON.stringify({
          type: "STATE",
          html: "<h2>Agreed</h2><p>Shipped</p>",
          height: 240,
        }),
      },
    });

    await fireEvent.press(getByText("Save Meeting Summary"));
    await waitFor(() => {
      expect(mockUpsertMinutesSummary).toHaveBeenCalledWith(
        "mtg-1",
        "<h2>Agreed</h2><p>Shipped</p>"
      );
      expect(onReload).toHaveBeenCalled();
    });

    await rerender(
      <MinutesTab
        meeting={makeMeeting("<h2>Agreed</h2><p>Shipped</p>")}
        canManage
        isLocked={false}
        onReload={onReload}
      />
    );
    expect(getByText("Edit Summary")).toBeTruthy();
    expect(getByText(/Last recorded by/)).toBeTruthy();
  });
});
