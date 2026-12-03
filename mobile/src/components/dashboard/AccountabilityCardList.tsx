import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AlertTriangle, ChevronRight } from "lucide-react-native";
import { COLORS, FONTS } from "../../theme/tokens";
import { getActionItemAssignees, type ActionItem } from "../../types";
import { formatShortDate, getRelativeDeadlineTag } from "../../utils/formatters";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";

const ACC_PALETTE = {
  surface: "#FFFFFF",
  border: "#E5E2D9",
  overdueBg: "#FFF6F4",
  overdueBorder: "#F4D7D2",
  overduePressed: "#FCECE9",
  cardPressed: "#FAF9F5",
  ink: "#131D1B",
  inkMuted: "#6E7774",
  dateNormal: "#55615E",
  dangerInk: "#B3392F",
  dangerText: "#A92B22",
  dangerBadgeBg: "#F8DEDA",
  dangerBadgeText: "#9E241B",
  trackBg: "#E3E0D6",
  tealFill: "#0B7A6B",
  codeBorder: "#E5E0D8",
  codeText: "#2E3835",
} as const;

type PillColors = { bg: string; text: string };

const PRIORITY_PILLS: Record<string, PillColors> = {
  CRITICAL: { bg: "#F8DEDA", text: "#A92B22" },
  HIGH: { bg: "#FCEBCB", text: "#7D4C00" },
  MEDIUM: { bg: "#E4ECF7", text: "#1E4A80" },
  LOW: { bg: "#ECEAE2", text: "#4D4B44" },
};

const STATUS_PILLS: Record<string, PillColors> = {
  IN_PROGRESS: { bg: "#DDF1EC", text: "#0B5E52" },
  COMPLETED: { bg: "#DDF1EC", text: "#0B5E52" },
  POSTPONED: { bg: "#FCEBCB", text: "#7D4C00" },
  CANCELLED: { bg: "#F8DEDA", text: "#A92B22" },
  PENDING: { bg: "#ECEAE2", text: "#4D4B44" },
};

const REL_TAG_PILLS: Record<"danger" | "warning" | "neutral" | "success", PillColors> = {
  danger: { bg: ACC_PALETTE.dangerBadgeBg, text: ACC_PALETTE.dangerBadgeText },
  warning: { bg: "#FCEBCB", text: "#7D4C00" },
  success: { bg: "#DDF1EC", text: "#0B5E52" },
  neutral: { bg: "#ECEAE2", text: "#4D4B44" },
};

export function AccountabilityCardList({
  items,
  inset = true,
}: {
  items: ActionItem[];
  inset?: boolean;
}) {
  if (items.length === 0) {
    return (
      <View style={!inset && styles.emptyCard}>
        <EmptyState
          title="No commitments recorded"
          description="Action items created from meeting decisions will appear here for tracking."
        />
      </View>
    );
  }

  return (
    <View style={[styles.list, !inset && styles.listFlush]}>
      {items.map((item) => {
        const assignees = getActionItemAssignees(item);
        const isCompleted = item.status === "COMPLETED";
        const isOverdue = item.overdue && !isCompleted;
        const relTag = getRelativeDeadlineTag(item.deadline, isCompleted);
        const progress = Math.min(100, Math.max(0, item.progressPercent || 0));

        const priorityTone = PRIORITY_PILLS[item.priority] || PRIORITY_PILLS.LOW;
        const statusTone = STATUS_PILLS[item.status] || STATUS_PILLS.PENDING;
        const relTone = relTag ? REL_TAG_PILLS[relTag.tone] : null;

        const firstName = assignees[0]?.name?.trim().split(/\s+/)[0] || assignees[0]?.name || "";
        const ownerLabel =
          assignees.length <= 1 ? firstName : `${firstName} +${assignees.length - 1}`;

        return (
          <Pressable
            key={item.id}
            onPress={() => router.push(`/(app)/action-items/${item.id}` as any)}
            style={({ pressed }) => [
              styles.card,
              isOverdue && styles.overdueCard,
              pressed && (isOverdue ? styles.overduePressed : styles.cardPressed),
            ]}
          >
            {/* Row 1: Action code + Priority pill + Status pill */}
            <View style={styles.metaRow}>
              <View style={styles.codeChip}>
                <Text style={styles.codeText}>{item.code}</Text>
              </View>
              <View style={[styles.pillBadge, { backgroundColor: priorityTone.bg }]}>
                <Text style={[styles.pillText, { color: priorityTone.text }]}>
                  {item.priority}
                </Text>
              </View>
              <View style={[styles.pillBadge, { backgroundColor: statusTone.bg }]}>
                <Text style={[styles.pillText, { color: statusTone.text }]}>
                  {item.status.replace(/_/g, " ")}
                </Text>
              </View>
            </View>

            {/* Row 2: Warning icon + Action title + Indented meeting code */}
            <View style={styles.titleBlock}>
              <View style={styles.titleRow}>
                {isOverdue ? (
                  <AlertTriangle
                    size={16}
                    color={ACC_PALETTE.dangerInk}
                    style={styles.warnIcon}
                  />
                ) : null}
                <Text style={styles.title} numberOfLines={2}>
                  {item.title}
                </Text>
              </View>
              {item.meeting?.code ? (
                <Text
                  style={[
                    styles.meetingCode,
                    isOverdue && styles.meetingCodeIndented,
                  ]}
                  numberOfLines={1}
                >
                  {item.meeting.code}
                </Text>
              ) : null}
            </View>

            {/* Row 3: Capsule progress bar + Right percentage */}
            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progress}%`,
                      backgroundColor: isOverdue
                        ? ACC_PALETTE.dangerInk
                        : ACC_PALETTE.tealFill,
                    },
                  ]}
                />
              </View>
              <Text style={styles.progressText}>{progress}%</Text>
            </View>

            {/* Row 4: Divider-free footer — Owner | Date + Overdue pill + Chevron */}
            <View style={styles.footerRow}>
              <View style={styles.assigneesWrap}>
                {assignees.length === 0 ? (
                  <Text style={styles.unassigned}>Unassigned</Text>
                ) : (
                  <>
                    <View style={styles.avatarStack}>
                      {assignees.slice(0, 3).map((u, idx) => (
                        <View
                          key={u.id}
                          style={[
                            styles.avatarRing,
                            { borderColor: isOverdue ? ACC_PALETTE.overdueBg : ACC_PALETTE.surface },
                            idx > 0 && styles.avatarOverlap,
                          ]}
                        >
                          <Avatar
                            name={u.name}
                            color={u.avatarColor}
                            url={u.avatarUrl}
                            size="sm"
                          />
                        </View>
                      ))}
                    </View>
                    <Text style={styles.assigneeName} numberOfLines={1}>
                      {ownerLabel}
                    </Text>
                  </>
                )}
              </View>

              <View style={styles.deadlineWrap}>
                <Text
                  style={[
                    styles.deadlineText,
                    isOverdue && styles.deadlineOverdue,
                  ]}
                >
                  {formatShortDate(item.deadline)}
                </Text>
                {relTag && relTone ? (
                  <View style={[styles.relPill, { backgroundColor: relTone.bg }]}>
                    <Text style={[styles.relText, { color: relTone.text }]}>
                      {relTag.text}
                    </Text>
                  </View>
                ) : null}
                <ChevronRight size={15} color={ACC_PALETTE.inkMuted} />
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: 12,
    gap: 12,
  },
  listFlush: {
    padding: 0,
  },
  emptyCard: {
    backgroundColor: ACC_PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ACC_PALETTE.border,
    overflow: "hidden",
  },
  card: {
    backgroundColor: ACC_PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ACC_PALETTE.border,
    padding: 15,
    gap: 11,
  },
  overdueCard: {
    backgroundColor: ACC_PALETTE.overdueBg,
    borderColor: ACC_PALETTE.overdueBorder,
  },
  cardPressed: {
    backgroundColor: ACC_PALETTE.cardPressed,
  },
  overduePressed: {
    backgroundColor: ACC_PALETTE.overduePressed,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  codeChip: {
    backgroundColor: ACC_PALETTE.surface,
    borderWidth: 1,
    borderColor: ACC_PALETTE.codeBorder,
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  codeText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: ACC_PALETTE.codeText,
    letterSpacing: 0.2,
  },
  pillBadge: {
    borderRadius: 9999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pillText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  titleBlock: {
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  warnIcon: {
    marginTop: 2,
    flexShrink: 0,
  },
  title: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 20,
    color: ACC_PALETTE.ink,
  },
  meetingCode: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: ACC_PALETTE.inkMuted,
  },
  meetingCodeIndented: {
    marginLeft: 24,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  progressTrack: {
    flex: 1,
    height: 7,
    borderRadius: 9999,
    backgroundColor: ACC_PALETTE.trackBg,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 9999,
  },
  progressText: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: ACC_PALETTE.ink,
    minWidth: 34,
    textAlign: "right",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  assigneesWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  avatarStack: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarRing: {
    borderRadius: 16,
    borderWidth: 1.5,
  },
  avatarOverlap: {
    marginLeft: -8,
  },
  assigneeName: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: ACC_PALETTE.ink,
  },
  unassigned: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkSubtle,
    fontStyle: "italic",
  },
  deadlineWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  deadlineText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: ACC_PALETTE.dateNormal,
  },
  deadlineOverdue: {
    color: ACC_PALETTE.dangerText,
  },
  relPill: {
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  relText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
});
