import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS, FONTS, SPACING } from "../../theme/tokens";

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.container}>
      {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
      {action ? <View style={styles.actionWrap}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xl,
    paddingVertical: 40,
    gap: 8,
  },
  iconWrap: {
    marginBottom: 4,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.inkSecondary,
    textAlign: "center",
  },
  description: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: "center",
    lineHeight: 19,
    maxWidth: 300,
  },
  actionWrap: {
    marginTop: 8,
  },
});
