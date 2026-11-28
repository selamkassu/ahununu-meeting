import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { COLORS, FONTS } from "../../theme/tokens";
import { getInitials, isLightHexColor } from "../../utils/formatters";

export function Avatar({
  name,
  color,
  url,
  size = "md",
}: {
  name: string;
  color?: string | null;
  url?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}) {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === "xs"
      ? 24
      : size === "sm"
        ? 30
        : size === "lg"
          ? 44
          : size === "xl"
            ? 64
            : 36;
  const fontSize =
    size === "xs"
      ? 9
      : size === "sm"
        ? 11
        : size === "lg"
          ? 15
          : size === "xl"
            ? 20
            : 12;

  if (url && !imgError) {
    return (
      <Image
        source={{ uri: url }}
        onError={() => setImgError(true)}
        style={[
          styles.image,
          { width: dims, height: dims, borderRadius: size === "xl" ? 16 : dims / 2 },
        ]}
      />
    );
  }

  const bgColor = color || COLORS.brand;
  const lightBg = isLightHexColor(bgColor);

  return (
    <View
      style={[
        styles.fallback,
        {
          width: dims,
          height: dims,
          borderRadius: size === "xl" ? 16 : dims / 2,
          backgroundColor: bgColor,
        },
      ]}
    >
      <Text
        style={[
          styles.initials,
          { fontSize, color: lightBg ? COLORS.brandDark : COLORS.white },
        ]}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontFamily: FONTS.bold,
  },
});
