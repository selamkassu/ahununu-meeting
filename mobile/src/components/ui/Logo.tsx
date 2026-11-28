import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { COLORS, FONTS } from "../../theme/tokens";

export function Logo({
  size = 42,
  withText = true,
  textVariant = "dark",
  subtitle = "Meeting Management Portal",
}: {
  size?: number;
  withText?: boolean;
  textVariant?: "light" | "dark";
  subtitle?: string;
}) {
  return (
    <View style={styles.row}>
      <Image
        source={require("../../../assets/logo.png")}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        resizeMode="contain"
      />
      {withText ? (
        <View>
          <Text
            style={[
              styles.title,
              {
                color: textVariant === "light" ? COLORS.white : COLORS.ink,
                fontSize: size < 34 ? 13 : 16,
              },
            ]}
          >
            Ahununu Logistics
          </Text>
          {subtitle ? (
            <Text
              style={[
                styles.subtitle,
                {
                  color:
                    textVariant === "light"
                      ? "rgba(255,255,255,0.75)"
                      : COLORS.inkMuted,
                },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    fontFamily: FONTS.bold,
    lineHeight: 20,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    lineHeight: 15,
  },
});
