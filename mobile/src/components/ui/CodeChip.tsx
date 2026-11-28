import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS, FONTS, RADII } from "../../theme/tokens";

/**
 * Ahununu manifest tracking chip (MTG-2026-0148, ACT-2026-0392, DEC-2026-0091)
 */
export function CodeChip({ children }: { children: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.text}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.inkMuted,
    letterSpacing: 0.3,
  },
});
