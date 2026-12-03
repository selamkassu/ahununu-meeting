import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check, ChevronDown, Lock, Search, X } from "lucide-react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { MeetingStatus } from "../../types";
import { Input } from "../ui/FormInput";
import { ModalSheet } from "../ui/ModalSheet";

export interface MeetingStatusVisual {
  bg: string;
  border: string;
  text: string;
  dot: string;
  description: string;
}

export const STATUS_DROPDOWN_OPTIONS: MeetingStatus[] = [
  "SCHEDULED",
  "IN_PROGRESS",
  "POSTPONED",
  "PENDING_SIGNATURES",
  "READY_FOR_APPROVAL",
  "COMPLETED",
  "CANCELLED",
];

export const MEETING_STATUS_VISUALS: Record<MeetingStatus, MeetingStatusVisual> = {
  SCHEDULED: {
    bg: "#F0F9FF",
    border: "#BAE6FD",
    text: "#075985",
    dot: "#0EA5E9",
    description: "Scheduled and awaiting session start",
  },
  IN_PROGRESS: {
    bg: "#FFFBEB",
    border: "#FDE68A",
    text: "#92400E",
    dot: "#F59E0B",
    description: "Live session with attendance & minutes open",
  },
  POSTPONED: {
    bg: "#FFFBEB",
    border: "#FCD34D",
    text: "#78350F",
    dot: "#D97706",
    description: "Deferred with postponement notice",
  },
  PENDING_SIGNATURES: {
    bg: "#FFF7ED",
    border: "#FED7AA",
    text: "#9A3412",
    dot: "#F97316",
    description: "Collecting participant digital signatures",
  },
  READY_FOR_APPROVAL: {
    bg: "#F0FDFA",
    border: "#99F6E4",
    text: "#115E59",
    dot: "#14B8A6",
    description: "All signatures collected — awaiting approval",
  },
  APPROVED: {
    bg: COLORS.brandSoft,
    border: "rgba(11, 122, 107, 0.30)",
    text: COLORS.brandDark,
    dot: COLORS.brand,
    description: "Formally certified and archived",
  },
  COMPLETED: {
    bg: "#ECFDF5",
    border: "#A7F3D0",
    text: "#065F46",
    dot: "#10B981",
    description: "Session ended with recorded outcomes",
  },
  CANCELLED: {
    bg: "#FFF1F2",
    border: "#FECDD3",
    text: "#9F1239",
    dot: "#F43F5E",
    description: "Session cancelled and archived",
  },
};

/**
 * Format enum status strings cleanly without underscores (e.g. READY_FOR_APPROVAL -> READY FOR APPROVAL).
 */
export function formatMeetingStatusLabel(status?: string | null): string {
  if (!status) return "";
  return status.replace(/_/g, " ");
}

export function getMeetingStatusVisual(status?: string | null): MeetingStatusVisual {
  const key = (status || "SCHEDULED") as MeetingStatus;
  return (
    MEETING_STATUS_VISUALS[key] || {
      bg: COLORS.surfaceSubtle,
      border: COLORS.border,
      text: COLORS.inkSecondary,
      dot: COLORS.inkMuted,
      description: "",
    }
  );
}

/**
 * Color-coded header status pill matching the web portal's status dropdown trigger.
 */
export function MeetingStatusTrigger({
  status,
  interactive,
  locked,
  busy = false,
  onPress,
}: {
  status: MeetingStatus;
  interactive: boolean;
  locked: boolean;
  busy?: boolean;
  onPress?: () => void;
}) {
  const visual = getMeetingStatusVisual(status);
  const label = formatMeetingStatusLabel(status);

  if (!interactive) {
    return (
      <View
        style={[
          styles.triggerPill,
          { backgroundColor: visual.bg, borderColor: visual.border },
        ]}
      >
        <View style={[styles.dot, { backgroundColor: visual.dot }]} />
        <Text style={[styles.triggerText, { color: visual.text }]}>{label}</Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={locked || busy}
      accessibilityRole="button"
      accessibilityLabel={`Meeting status ${label}`}
      accessibilityState={{ disabled: locked || busy }}
      style={({ pressed }) => [
        styles.triggerPill,
        locked
          ? styles.triggerPillLocked
          : { backgroundColor: visual.bg, borderColor: visual.border },
        pressed && !locked && !busy && styles.triggerPressed,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: visual.dot }]} />
      <Text
        style={[
          styles.triggerText,
          { color: locked ? COLORS.inkMuted : visual.text },
        ]}
      >
        {label}
      </Text>
      {locked ? (
        <Lock size={12} color={COLORS.inkMuted} />
      ) : (
        <ChevronDown size={13} color={visual.text} />
      )}
    </Pressable>
  );
}

/**
 * Searchable bottom sheet picker for transitioning meeting lifecycle statuses.
 */
export function MeetingStatusSheet({
  open,
  currentStatus,
  onClose,
  onSelect,
}: {
  open: boolean;
  currentStatus: MeetingStatus;
  onClose: () => void;
  onSelect: (nextStatus: MeetingStatus) => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) {
      setQuery("");
    }
  }, [open]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return STATUS_DROPDOWN_OPTIONS;
    return STATUS_DROPDOWN_OPTIONS.filter((st) => {
      const label = formatMeetingStatusLabel(st).toLowerCase();
      const desc = getMeetingStatusVisual(st).description.toLowerCase();
      return label.includes(q) || desc.includes(q);
    });
  }, [query]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Update Session Status"
      subtitle="Select a meeting lifecycle status. Formal approval uses Approve Meeting."
    >
      <View style={styles.searchWrap}>
        <Search size={15} color={COLORS.inkSubtle} />
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Search status..."
          autoCapitalize="none"
          style={styles.searchInput}
        />
        {query ? (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <X size={15} color={COLORS.inkSubtle} />
          </Pressable>
        ) : null}
      </View>

      {filteredOptions.length === 0 ? (
        <Text style={styles.emptyText}>No matching statuses found.</Text>
      ) : (
        <View style={styles.optionList}>
          {filteredOptions.map((st) => {
            const visual = getMeetingStatusVisual(st);
            const label = formatMeetingStatusLabel(st);
            const selected = st === currentStatus;
            return (
              <Pressable
                key={st}
                onPress={() => {
                  onClose();
                  onSelect(st);
                }}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.optionRow,
                  selected && {
                    backgroundColor: visual.bg,
                    borderColor: visual.border,
                  },
                  pressed && styles.optionPressed,
                ]}
              >
                <View style={[styles.optionDot, { backgroundColor: visual.dot }]} />
                <View style={styles.flex}>
                  <Text
                    style={[
                      styles.optionLabel,
                      selected && { color: visual.text },
                    ]}
                  >
                    {label}
                  </Text>
                  <Text style={styles.optionDesc}>{visual.description}</Text>
                </View>
                {selected ? <Check size={16} color={visual.text} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  triggerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  triggerPillLocked: {
    backgroundColor: COLORS.canvas,
    borderColor: COLORS.border,
  },
  triggerPressed: {
    opacity: 0.8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: RADII.full,
  },
  triggerText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
  },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 8,
    minHeight: 38,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: "center",
    paddingVertical: SPACING.lg,
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
  },
  optionPressed: {
    opacity: 0.85,
  },
  optionDot: {
    width: 9,
    height: 9,
    borderRadius: RADII.full,
  },
  optionLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    letterSpacing: 0.3,
  },
  optionDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
});
