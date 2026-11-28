import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect, Stack, router } from "expo-router";
import NetInfo from "@react-native-community/netinfo";
import { ArrowLeft, Home, Menu, WifiOff } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { getDefaultHomeRoute } from "../../utils/permissions";

export default function AppShellLayout() {
  const { user, loading, biometricLocked, hasPermission } = useAuth();
  const [isOffline, setIsOffline] = useState(false);
  const insets = useSafeAreaInsets();
  const homeRoute = getDefaultHomeRoute(hasPermission);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsub();
  }, []);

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

  return (
    <View style={styles.flex}>
      {isOffline ? (
        <View style={[styles.offlineBanner, { paddingTop: Math.max(insets.top, 6) }]}>
          <WifiOff size={14} color={COLORS.white} />
          <Text style={styles.offlineText}>
            No internet connection — showing cached data
          </Text>
        </View>
      ) : null}
      <Stack
        screenOptions={({ navigation }) => ({
          headerStyle: { backgroundColor: COLORS.surface },
          headerTintColor: COLORS.ink,
          headerTitleStyle: { fontFamily: FONTS.bold, fontSize: 16 },
          headerShadowVisible: false,
          contentStyle: styles.stackContent,
          headerLeft: ({ tintColor, canGoBack }) => (
            <Pressable
              onPress={() => {
                if (canGoBack && navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  router.replace(homeRoute as any);
                }
              }}
              hitSlop={10}
              accessibilityLabel={canGoBack ? "Go back" : "Go to Dashboard"}
              style={styles.headerNavBtn}
            >
              {canGoBack ? (
                <ArrowLeft size={20} color={tintColor || COLORS.ink} />
              ) : (
                <View style={styles.homePill}>
                  <Home size={15} color={COLORS.brand} />
                  <Text style={styles.homePillText}>Home</Text>
                </View>
              )}
            </Pressable>
          ),
          headerRight: ({ canGoBack }) => (
            <Pressable
              onPress={() =>
                router.replace(
                  (canGoBack ? homeRoute : "/(app)/(tabs)/more") as any
                )
              }
              hitSlop={10}
              accessibilityLabel={canGoBack ? "Go to portal home" : "Open portal menu"}
              style={styles.headerMenuBtn}
            >
              {canGoBack ? (
                <Home size={18} color={COLORS.inkSecondary} />
              ) : (
                <View style={styles.menuPill}>
                  <Menu size={15} color={COLORS.inkSecondary} />
                  <Text style={styles.menuPillText}>Menu</Text>
                </View>
              )}
            </Pressable>
          ),
        })}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="meetings/[id]" options={{ title: "Meeting Details" }} />
        <Stack.Screen
          name="meetings/create"
          options={{ title: "Schedule Meeting", presentation: "modal" }}
        />
        <Stack.Screen name="action-items/[id]" options={{ title: "Action Item" }} />
        <Stack.Screen name="agenda" options={{ title: "Upcoming Agenda" }} />
        <Stack.Screen name="minutes" options={{ title: "Meeting Minutes" }} />
        <Stack.Screen name="decisions" options={{ title: "Decisions Registry" }} />
        <Stack.Screen name="documents" options={{ title: "Documents Archive" }} />
        <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
        <Stack.Screen name="reports" options={{ title: "Reports & Analytics" }} />
        <Stack.Screen name="profile" options={{ title: "My Profile" }} />
        <Stack.Screen name="settings" options={{ title: "System Settings" }} />
        <Stack.Screen name="admin/departments" options={{ title: "Departments" }} />
        <Stack.Screen name="admin/users" options={{ title: "User Management" }} />
        <Stack.Screen name="admin/user-approvals" options={{ title: "User Approvals" }} />
        <Stack.Screen name="admin/roles" options={{ title: "Roles & Permissions" }} />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minHeight: 0,
    ...(Platform.OS === "web" ? { overflow: "hidden" as const } : null),
  },
  stackContent: {
    flex: 1,
    minHeight: 0,
    backgroundColor: COLORS.canvas,
  },
  headerNavBtn: {
    marginLeft: Platform.OS === "web" ? 12 : 4,
    paddingVertical: 4,
    paddingRight: 8,
    justifyContent: "center",
  },
  headerMenuBtn: {
    marginRight: Platform.OS === "web" ? 12 : 4,
    paddingVertical: 4,
    paddingLeft: 8,
    justifyContent: "center",
  },
  homePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: "rgba(11, 122, 107, 0.25)",
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  homePillText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.brand,
  },
  menuPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  menuPillText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.inkSecondary,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
  },
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.danger,
    paddingBottom: 6,
    paddingHorizontal: SPACING.md,
  },
  offlineText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.white,
  },
});
