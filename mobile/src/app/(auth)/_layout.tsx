import React from "react";
import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { getDefaultHomeRoute } from "../../utils/permissions";

export default function AuthLayout() {
  const { user, loading, biometricLocked, hasPermission } = useAuth();

  if (!loading && user && !biometricLocked) {
    return <Redirect href={getDefaultHomeRoute(hasPermission) as any} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="biometric-lock" />
    </Stack>
  );
}
