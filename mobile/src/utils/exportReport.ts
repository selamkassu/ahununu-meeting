import { Platform } from "react-native";
import * as Print from "expo-print";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as XLSX from "xlsx";
import {
  getActionItemAssignees,
  type DepartmentPerformanceItem,
  type MeetingDetail,
  type MinutesOverviewItem,
} from "../types";
import { formatFullDate, stripHtml } from "./formatters";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sharePdfFromHtml(html: string, title: string): Promise<void> {
  if (Platform.OS === "web") {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: "application/pdf",
      dialogTitle: title,
      UTI: "com.adobe.pdf",
    });
  } else {
    await Print.printAsync({ html });
  }
}

async function shareWorkbook(wb: XLSX.WorkBook, filename: string): Promise<void> {
  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeName;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, safeName);
  await file.write(new Uint8Array(bytes));
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing is unavailable on this device.");
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    dialogTitle: safeName,
  });
}

export async function exportMeetingMinutesPdf(meeting: MeetingDetail): Promise<void> {
  const summary = meeting.minutes.find(
    (m) => m.type === "SUMMARY" || (!m.type && !m.attendeeId)
  );
  const attendeeNotes = meeting.minutes.filter((m) => m.type === "ATTENDEE");

  const decisionsHtml =
    meeting.decisions.length > 0
      ? `<h3>Decisions (${meeting.decisions.length})</h3><ul>${meeting.decisions
          .map(
            (d) =>
              `<li><strong>${escapeHtml(d.code)}</strong> — ${escapeHtml(d.title)} (${escapeHtml(d.status)})</li>`
          )
          .join("")}</ul>`
      : "";

  const actionsHtml =
    meeting.actionItems.length > 0
      ? `<h3>Action Items (${meeting.actionItems.length})</h3><ul>${meeting.actionItems
          .map((a) => {
            const owners = getActionItemAssignees(a)
              .map((u) => u.name)
              .join(", ");
            return `<li><strong>${escapeHtml(a.code)}</strong> — ${escapeHtml(a.title)} (${escapeHtml(owners || "Unassigned")}, ${a.progressPercent}%)</li>`;
          })
          .join("")}</ul>`
      : "";

  const attendeeHtml =
    attendeeNotes.length > 0
      ? `<h3>Attendee Notes</h3>${attendeeNotes
          .map(
            (n) =>
              `<p><strong>${escapeHtml(n.attendee?.name || n.attendeeName || "Attendee")}:</strong></p>${n.content}`
          )
          .join("")}`
      : "";

  const html = `
  <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; color: #16202A; padding: 24px; line-height: 1.5; }
        .header { border-bottom: 2px solid #0B7A6B; padding-bottom: 12px; margin-bottom: 16px; }
        .brand { color: #0B7A6B; font-size: 13px; font-weight: bold; text-transform: uppercase; }
        .title { font-size: 20px; font-weight: bold; margin: 6px 0; }
        .meta { font-size: 12px; color: #5B6B7A; }
        h3 { color: #0B7A6B; border-bottom: 1px solid #E4E7EC; padding-bottom: 4px; margin-top: 20px; }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="brand">Ahununu Logistics — Meeting Management Portal</div>
        <div class="title">${escapeHtml(meeting.title)}</div>
        <div class="meta">${escapeHtml(meeting.code)} · ${escapeHtml(formatFullDate(meeting.date))} · ${escapeHtml(meeting.startTime)}–${escapeHtml(meeting.endTime)} · ${escapeHtml(meeting.department?.name || "")}</div>
      </div>
      <h3>Meeting Summary</h3>
      ${summary?.content || "<p><em>No summary recorded.</em></p>"}
      ${attendeeHtml}
      ${decisionsHtml}
      ${actionsHtml}
    </body>
  </html>`;

  await sharePdfFromHtml(html, `${meeting.code}-minutes.pdf`);
}

export async function exportMeetingMinutesExcel(meeting: MeetingDetail): Promise<void> {
  const wb = XLSX.utils.book_new();
  const rows = [
    ["Meeting Code", meeting.code],
    ["Title", meeting.title],
    ["Department", meeting.department?.name || ""],
    ["Date", formatFullDate(meeting.date)],
    ["Status", meeting.status],
    ["Summary", stripHtml(meeting.minutes.find((m) => m.type === "SUMMARY")?.content)],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Minutes");

  if (meeting.actionItems.length > 0) {
    const actionRows = meeting.actionItems.map((a) => ({
      Code: a.code,
      Title: a.title,
      Assignees: getActionItemAssignees(a)
        .map((u) => u.name)
        .join(", "),
      Status: a.status,
      Progress: `${a.progressPercent}%`,
      Deadline: formatFullDate(a.deadline),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(actionRows),
      "Action Items"
    );
  }

  await shareWorkbook(wb, `${meeting.code}-minutes.xlsx`);
}

export async function exportAllMinutesPdf(items: MinutesOverviewItem[]): Promise<void> {
  const rows = items
    .map(
      (m) => `
      <tr>
        <td><strong>${escapeHtml(m.meeting.title)}</strong><br/><small>${escapeHtml(m.meeting.code)}</small></td>
        <td>${escapeHtml(m.meeting.department?.name || "General")}</td>
        <td>${escapeHtml(formatFullDate(m.meeting.date))}</td>
        <td>${m.content}</td>
        <td>${escapeHtml(m.recordedBy.name)}</td>
      </tr>`
    )
    .join("");

  const html = `
  <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; color: #16202A; padding: 20px; }
        h1 { color: #0B7A6B; font-size: 18px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 12px; }
        th, td { border: 1px solid #E4E7EC; padding: 6px; text-align: left; vertical-align: top; }
        th { background: #F6F7F9; }
      </style>
    </head>
    <body>
      <h1>Ahununu Logistics — Corporate Minutes Overview (${items.length})</h1>
      <table>
        <thead><tr><th>Meeting</th><th>Department</th><th>Date</th><th>Minutes</th><th>Recorded By</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </body>
  </html>`;

  await sharePdfFromHtml(html, "Ahununu-Minutes-Overview.pdf");
}

export async function exportDepartmentPerformancePdf(
  items: DepartmentPerformanceItem[]
): Promise<void> {
  const rows = items
    .map(
      (d) => `
      <tr>
        <td>${escapeHtml(d.department)}</td>
        <td>${d.total}</td>
        <td>${d.completed}</td>
        <td>${d.overdue}</td>
        <td><strong>${d.completionRate}%</strong></td>
      </tr>`
    )
    .join("");

  const html = `
  <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; color: #16202A; padding: 24px; }
        h1 { color: #0B7A6B; font-size: 18px; margin-bottom: 4px; }
        p { font-size: 12px; color: #5B6B7A; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 14px; }
        th, td { border: 1px solid #E4E7EC; padding: 8px; text-align: left; }
        th { background: #F6F7F9; }
      </style>
    </head>
    <body>
      <h1>Ahununu Logistics — Department Performance Report</h1>
      <p>Generated ${escapeHtml(new Date().toLocaleString())}</p>
      <table>
        <thead><tr><th>Department</th><th>Total Actions</th><th>Completed</th><th>Overdue</th><th>Completion Rate</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </body>
  </html>`;

  await sharePdfFromHtml(html, "Ahununu-Department-Performance.pdf");
}

export async function exportDepartmentPerformanceExcel(
  items: DepartmentPerformanceItem[]
): Promise<void> {
  const wb = XLSX.utils.book_new();
  const rows = items.map((d) => ({
    Department: d.department,
    Total: d.total,
    Completed: d.completed,
    Overdue: d.overdue,
    "Completion Rate (%)": d.completionRate,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(rows),
    "Department Performance"
  );
  await shareWorkbook(wb, "Ahununu-Department-Performance.xlsx");
}
