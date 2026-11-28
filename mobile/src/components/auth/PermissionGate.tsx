import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../theme/tokens";
import { AccessDenied } from "./AccessDenied";

export function PermissionGate({
  permission,
  anyPermissions,
  allPermissions,
  resourceName,
  children,
}: {
  permission?: string;
  anyPermissions?: string[];
  allPermissions?: string[];
  resourceName?: string;
  children: React.ReactNode;
}) {
  const { user, loading, hasPermission, hasAnyPermission } = useAuth();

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

  let authorized = true;
  if (permission) {
    authorized = hasPermission(permission);
  } else if (anyPermissions && anyPermissions.length > 0) {
    authorized = hasAnyPermission(...anyPermissions);
  } else if (allPermissions && allPermissions.length > 0) {
    authorized = allPermissions.every((p) => hasPermission(p));
  }

  if (!authorized) {
    const hint = permission || anyPermissions?.[0] || allPermissions?.[0];
    return <AccessDenied permission={hint} resourceName={resourceName} />;
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
  },
});
