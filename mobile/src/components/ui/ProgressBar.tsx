import React from "react";
import { StyleSheet, View } from "react-native";
import { COLORS, RADII } from "../../theme/tokens";

export function ProgressBar({
  percent,
  tone = "brand",
  height = 6,
}: {
  percent: number;
  tone?: "brand" | "success" | "danger" | "warning";
  height?: number;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const fillColor =
    tone === "success"
      ? COLORS.success
      : tone === "danger"
        ? COLORS.danger
        : tone === "warning"
          ? COLORS.warning
          : COLORS.brand;

  return (
    <View style={[styles.track, { height }]}>
      <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: fillColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: "100%",
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.full,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: RADII.full,
  },
});
