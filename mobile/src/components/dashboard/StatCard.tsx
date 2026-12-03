import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, FONTS, RADII } from "../../theme/tokens";
import { Card } from "../ui/Card";

export type StatTone =
  | "brand"
  | "accent"
  | "info"
  | "lavender"
  | "pine"
  | "mint"
  | "success"
  | "danger"
  | "warning"
  | "neutral";

const DEFAULT_HINT_COLOR = "#0B7A6B";
const DANGER_HINT_COLOR = "#B3392F";

const TONE_MAP: Record<
  StatTone,
  { bg: string; iconColor: string; hintColor: string }
> = {
  brand: { bg: "#0B7A6B", iconColor: COLORS.white, hintColor: DEFAULT_HINT_COLOR },
  accent: { bg: COLORS.accentTint, iconColor: "#0B7A6B", hintColor: DEFAULT_HINT_COLOR },
  info: { bg: "#E4ECF7", iconColor: "#1E4A80", hintColor: DEFAULT_HINT_COLOR },
  lavender: { bg: "#EFE9F8", iconColor: "#4B3578", hintColor: DEFAULT_HINT_COLOR },
  pine: { bg: "#08493F", iconColor: COLORS.white, hintColor: DEFAULT_HINT_COLOR },
  mint: { bg: "#DDF1EC", iconColor: "#0B5E52", hintColor: DEFAULT_HINT_COLOR },
  success: { bg: "#DDF1EC", iconColor: "#0B5E52", hintColor: DEFAULT_HINT_COLOR },
  warning: { bg: "#FCEBCB", iconColor: "#8A5800", hintColor: DEFAULT_HINT_COLOR },
  danger: { bg: "#F8DEDA", iconColor: "#A92B22", hintColor: DANGER_HINT_COLOR },
  neutral: { bg: "#ECEAE2", iconColor: "#4D4B44", hintColor: DEFAULT_HINT_COLOR },
};

export interface StatCardProps {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  tone?: StatTone;
  hint?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

/**
 * Compact 3-row KPI StatCard:
 * - Row 1: full-width single-line metric title
 * - Row 2: large bold metric value left + 36x36 rounded-square icon badge right
 * - Row 3: full-width status caption
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: StatCardProps) {
  const palette = TONE_MAP[tone];
  const resolvedA11yLabel =
    accessibilityLabel || `${label}: ${value}${hint ? `, ${hint}` : ""}`;

  const content = (
    <>
      <Text
        style={styles.label}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.88}
      >
        {label}
      </Text>

      <View style={styles.middleRow}>
        <Text style={styles.value}>{value}</Text>
        <View style={[styles.iconBox, { backgroundColor: palette.bg }]}>
          <Icon size={18} color={palette.iconColor} />
        </View>
      </View>

      {hint ? (
        <Text
          style={[styles.hint, { color: palette.hintColor }]}
          numberOfLines={1}
        >
          {hint}
        </Text>
      ) : null}
    </>
  );

  return (
    <Card style={styles.card}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={resolvedA11yLabel}
          accessibilityHint={accessibilityHint}
          testID={testID}
          style={({ pressed }) => [styles.innerCol, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
      ) : (
        <View
          accessibilityLabel={resolvedA11yLabel}
          accessibilityHint={accessibilityHint}
          testID={testID}
          style={styles.innerCol}
        >
          {content}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    alignSelf: "stretch",
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E2D9",
    shadowColor: COLORS.black,
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  innerCol: {
    flex: 1,
    flexDirection: "column",
    justifyContent: "space-between",
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  pressed: {
    backgroundColor: "#FAF9F5",
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: "#55615E",
    lineHeight: 16,
    letterSpacing: -0.25,
  },
  middleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 6,
  },
  value: {
    fontFamily: FONTS.bold,
    fontSize: 27,
    lineHeight: 31,
    color: "#131D1B",
    fontVariant: ["tabular-nums"],
  },
  hint: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    lineHeight: 15,
    letterSpacing: -0.2,
    color: DEFAULT_HINT_COLOR,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
