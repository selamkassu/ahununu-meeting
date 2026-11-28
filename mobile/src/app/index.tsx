import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/tokens";
import { getDefaultHomeRoute } from "../utils/permissions";

export default function EntryIndex() {
  const { user, loading, biometricLocked, hasPermission } = useAuth();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (biometricLocked) {
    return <Redirect href="/(auth)/biometric-lock" />;
  }

  return <Redirect href={getDefaultHomeRoute(hasPermission) as any} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
  },
});
