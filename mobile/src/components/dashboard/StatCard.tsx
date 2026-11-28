import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { Card } from "../ui/Card";

export type StatTone =
  | "brand"
  | "accent"
  | "info"
  | "success"
  | "danger"
  | "warning"
  | "neutral";

const TONE_MAP: Record<StatTone, { bg: string; iconColor: string }> = {
  brand: { bg: COLORS.brand, iconColor: COLORS.white },
  accent: { bg: COLORS.accentTint, iconColor: COLORS.brand },
  info: { bg: COLORS.infoBg, iconColor: COLORS.info },
  success: { bg: COLORS.successBg, iconColor: COLORS.success },
  warning: { bg: COLORS.warningBg, iconColor: COLORS.warning },
  danger: { bg: COLORS.dangerBg, iconColor: COLORS.danger },
  neutral: { bg: COLORS.surfaceSubtle, iconColor: COLORS.inkMuted },
};

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  tone?: StatTone;
  hint?: string;
}) {
  const palette = TONE_MAP[tone];

  return (
    <Card style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.label} numberOfLines={2}>
          {label}
        </Text>
        <View style={[styles.iconBox, { backgroundColor: palette.bg }]}>
          <Icon size={17} color={palette.iconColor} />
        </View>
      </View>
      <Text style={styles.value}>{value}</Text>
      {hint ? (
        <Text style={styles.hint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    padding: SPACING.md + 2,
    gap: 6,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkMuted,
    lineHeight: 16,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  value: {
    fontFamily: FONTS.bold,
    fontSize: 24,
    color: COLORS.ink,
    fontVariant: ["tabular-nums"],
  },
  hint: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.brand,
  },
});
