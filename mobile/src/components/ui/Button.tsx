import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { renderTextChildren } from "./renderTextChildren";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "warning";

export function Button({
  children,
  variant = "primary",
  onPress,
  disabled = false,
  loading = false,
  fullWidth = false,
  compact = false,
  icon,
  style,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  variant?: ButtonVariant;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  accessibilityLabel?: string;
}) {
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled || !onPress) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        fullWidth && styles.fullWidth,
        variantStyles[variant],
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "secondary" || variant === "ghost" ? COLORS.brand : COLORS.white}
        />
      ) : icon ? (
        <View style={styles.iconWrap}>{icon}</View>
      ) : null}
      {renderTextChildren(
        children,
        [
          styles.label,
          compact && styles.compactLabel,
          labelVariantStyles[variant],
        ],
        1
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
    minHeight: 42,
  },
  compact: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    minHeight: 34,
  },
  fullWidth: {
    width: "100%",
  },
  iconWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 14,
  },
  compactLabel: {
    fontSize: 12,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
});

const variantStyles = StyleSheet.create({
  primary: {
    backgroundColor: COLORS.brand,
  },
  secondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  ghost: {
    backgroundColor: "transparent",
  },
  danger: {
    backgroundColor: COLORS.danger,
  },
  warning: {
    backgroundColor: COLORS.warning,
  },
});

const labelVariantStyles = StyleSheet.create({
  primary: { color: COLORS.white },
  secondary: { color: COLORS.inkSecondary },
  ghost: { color: COLORS.brand },
  danger: { color: COLORS.white },
  warning: { color: COLORS.white },
});
