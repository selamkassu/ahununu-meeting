import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Redirect } from "expo-router";
import { COLORS } from "../theme/tokens";

export default function OAuthRedirectFallback() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.brand} />
      <Redirect href="/" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
  },
});
