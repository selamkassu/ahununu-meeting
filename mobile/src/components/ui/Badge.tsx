import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldAlert } from "lucide-react-native";
import { COLORS, FONTS, RADII } from "../../theme/tokens";
import { renderTextChildren } from "./renderTextChildren";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "brand";

const TONE_MAP: Record<BadgeTone, { bg: string; text: string; border: string }> = {
  neutral: { bg: COLORS.surfaceSubtle, text: COLORS.inkMuted, border: COLORS.border },
  info: { bg: COLORS.infoBg, text: COLORS.infoText, border: COLORS.infoBorder },
  success: { bg: COLORS.successBg, text: COLORS.successText, border: COLORS.successBorder },
  warning: { bg: COLORS.warningBg, text: COLORS.warningText, border: COLORS.warningBorder },
  danger: { bg: COLORS.dangerBg, text: COLORS.dangerText, border: COLORS.dangerBorder },
  brand: { bg: COLORS.brandSoft, text: COLORS.brandDark, border: "rgba(11, 122, 107, 0.25)" },
};

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "SCHEDULED":
    case "READY_FOR_APPROVAL":
      return "info";
    case "IN_PROGRESS":
    case "PENDING_SIGNATURES":
    case "POSTPONED":
    case "FORCE_APPROVED":
    case "OPEN":
      return "warning";
    case "APPROVED":
      return "brand";
    case "COMPLETED":
    case "IMPLEMENTED":
    case "ACTIVE":
    case "ACCEPTED":
    case "ATTENDED":
      return "success";
    case "CANCELLED":
    case "REVERSED":
    case "DECLINED":
    case "REJECTED":
    case "DEACTIVATED":
      return "danger";
    default:
      return "neutral";
  }
}

export function priorityTone(priority: string): BadgeTone {
  switch (priority) {
    case "CRITICAL":
      return "danger";
    case "HIGH":
      return "warning";
    case "MEDIUM":
      return "info";
    default:
      return "neutral";
  }
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  const palette = TONE_MAP[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      {renderTextChildren(children, [styles.text, { color: palette.text }])}
    </View>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone(status)}>{status.replace(/_/g, " ")}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge tone={priorityTone(priority)}>{priority}</Badge>;
}

export function ForceApprovedBadge() {
  return (
    <View style={styles.forceBadge}>
      <ShieldAlert size={11} color="#B45309" />
      <Text style={styles.forceText}>FORCE APPROVED</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    borderRadius: RADII.full,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  text: {
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  forceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: "#FCD34D",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  forceText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: "#78350F",
    letterSpacing: 0.4,
  },
});
