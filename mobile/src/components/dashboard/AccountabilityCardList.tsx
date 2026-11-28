import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AlertTriangle, Calendar, ChevronRight } from "lucide-react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { getActionItemAssignees, type ActionItem } from "../../types";
import { formatShortDate, getRelativeDeadlineTag } from "../../utils/formatters";
import { Avatar } from "../ui/Avatar";
import { PriorityBadge, StatusBadge } from "../ui/Badge";
import { CodeChip } from "../ui/CodeChip";
import { EmptyState } from "../ui/EmptyState";
import { ProgressBar } from "../ui/ProgressBar";

export function AccountabilityCardList({ items }: { items: ActionItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No commitments recorded"
        description="Action items created from meeting decisions will appear here for tracking."
      />
    );
  }

  return (
    <View style={styles.list}>
      {items.map((item) => {
        const assignees = getActionItemAssignees(item);
        const isCompleted = item.status === "COMPLETED";
        const isOverdue = item.overdue && !isCompleted;
        const relTag = getRelativeDeadlineTag(item.deadline, isCompleted);

        return (
          <Pressable
            key={item.id}
            onPress={() => router.push(`/(app)/action-items/${item.id}` as any)}
            style={({ pressed }) => [
              styles.card,
              isOverdue && styles.overdueCard,
              pressed && styles.pressed,
            ]}
          >
            {/* Left urgency accent strip */}
            <View
              style={[
                styles.accentBar,
                {
                  backgroundColor: isOverdue
                    ? COLORS.danger
                    : isCompleted
                      ? COLORS.success
                      : COLORS.brand,
                },
              ]}
            />

            <View style={styles.body}>
              {/* Header row: tracking code + priority + status */}
              <View style={styles.metaRow}>
                <CodeChip>{item.code}</CodeChip>
                {item.meeting?.code ? (
                  <Text style={styles.meetingCode}>{item.meeting.code}</Text>
                ) : null}
                <View style={styles.spacer} />
                <PriorityBadge priority={item.priority} />
                <StatusBadge status={item.status} />
              </View>

              {/* Title & description */}
              <View style={styles.titleRow}>
                {isOverdue ? (
                  <AlertTriangle
                    size={15}
                    color={COLORS.danger}
                    style={styles.warnIcon}
                  />
                ) : null}
                <Text style={styles.title} numberOfLines={2}>
                  {item.title}
                </Text>
              </View>

              {item.description?.trim() ? (
                <Text style={styles.desc} numberOfLines={2}>
                  {item.description}
                </Text>
              ) : null}

              {/* Progress bar */}
              <View style={styles.progressRow}>
                <View style={styles.progressWrap}>
                  <ProgressBar
                    percent={item.progressPercent}
                    tone={isOverdue ? "danger" : isCompleted ? "success" : "brand"}
                  />
                </View>
                <Text style={styles.progressText}>{item.progressPercent}%</Text>
              </View>

              {/* Footer: Assignees + Deadline + Inspect */}
              <View style={styles.footerRow}>
                <View style={styles.assigneesWrap}>
                  {assignees.length === 0 ? (
                    <Text style={styles.unassigned}>Unassigned</Text>
                  ) : (
                    <>
                      <View style={styles.avatarStack}>
                        {assignees.slice(0, 3).map((u) => (
                          <View key={u.id} style={styles.avatarRing}>
                            <Avatar
                              name={u.name}
                              color={u.avatarColor}
                              url={u.avatarUrl}
                              size="xs"
                            />
                          </View>
                        ))}
                      </View>
                      <Text style={styles.assigneeName} numberOfLines={1}>
                        {assignees.length === 1
                          ? assignees[0].name
                          : `${assignees[0].name} +${assignees.length - 1}`}
                      </Text>
                    </>
                  )}
                </View>

                <View style={styles.deadlineWrap}>
                  <Calendar size={12} color={isOverdue ? COLORS.danger : COLORS.inkMuted} />
                  <Text
                    style={[
                      styles.deadlineText,
                      isOverdue && { color: COLORS.danger, fontFamily: FONTS.bold },
                    ]}
                  >
                    {formatShortDate(item.deadline)}
                  </Text>
                  {relTag ? (
                    <Text
                      style={[
                        styles.relTag,
                        relTag.tone === "danger"
                          ? styles.relDanger
                          : relTag.tone === "warning"
                            ? styles.relWarning
                            : styles.relNeutral,
                      ]}
                    >
                      {relTag.text}
                    </Text>
                  ) : null}
                  <ChevronRight size={15} color={COLORS.inkSubtle} />
                </View>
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
    padding: SPACING.md,
    gap: SPACING.md,
  },
  card: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
  },
  overdueCard: {
    borderColor: COLORS.dangerBorder,
    backgroundColor: "#FFFAFA",
  },
  pressed: {
    opacity: 0.9,
  },
  accentBar: {
    width: 4,
  },
  body: {
    flex: 1,
    padding: SPACING.md,
    gap: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  meetingCode: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.inkSubtle,
  },
  spacer: { flex: 1 },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  warnIcon: {
    marginTop: 2,
  },
  title: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink,
    lineHeight: 19,
  },
  desc: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  progressWrap: {
    flex: 1,
  },
  progressText: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    minWidth: 34,
    textAlign: "right",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  assigneesWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  avatarStack: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarRing: {
    marginRight: -6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  assigneeName: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginLeft: 6,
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
    gap: 5,
  },
  deadlineText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: COLORS.inkBody,
  },
  relTag: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: "hidden",
  },
  relDanger: { backgroundColor: COLORS.dangerBg, color: COLORS.dangerText },
  relWarning: { backgroundColor: COLORS.warningBg, color: COLORS.warningText },
  relNeutral: { backgroundColor: COLORS.surfaceSubtle, color: COLORS.inkMuted },
});
