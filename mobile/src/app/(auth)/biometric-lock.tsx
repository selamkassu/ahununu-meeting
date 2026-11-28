import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Fingerprint, LogOut } from "lucide-react-native";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Logo } from "../../components/ui/Logo";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { getDefaultHomeRoute } from "../../utils/permissions";

export default function BiometricLockScreen() {
  const { user, unlockWithBiometrics, logout, hasPermission } = useAuth();
  const [busy, setBusy] = useState(false);

  const attemptUnlock = async () => {
    setBusy(true);
    try {
      const ok = await unlockWithBiometrics();
      if (ok) {
        router.replace(getDefaultHomeRoute(hasPermission) as any);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    attemptUnlock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUsePassword = async () => {
    await logout();
    router.replace("/(auth)/login");
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.wrap}>
        <Card style={styles.card}>
          <Logo size={40} withText />

          <View style={styles.userBox}>
            <Avatar
              name={user?.name || "User"}
              color={user?.avatarColor}
              url={user?.avatarUrl}
              size="lg"
            />
            <View style={styles.userMeta}>
              <Text style={styles.userName}>{user?.name || "Portal User"}</Text>
              <Text style={styles.userEmail} numberOfLines={1}>
                {user?.email}
              </Text>
            </View>
          </View>

          <Text style={styles.promptText}>
            Verify your identity with Face ID or Fingerprint to resume your session.
          </Text>

          <Button
            variant="primary"
            fullWidth
            loading={busy}
            onPress={attemptUnlock}
            icon={<Fingerprint size={18} color={COLORS.white} />}
          >
            Unlock Portal
          </Button>

          <Button
            variant="ghost"
            fullWidth
            onPress={handleUsePassword}
            icon={<LogOut size={16} color={COLORS.brand} />}
          >
            Sign in with Password
          </Button>
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.canvas },
  wrap: { flex: 1, justifyContent: "center", padding: SPACING.xl },
  card: { padding: SPACING.xl, gap: SPACING.lg, alignItems: "center" },
  userBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    width: "100%",
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  userMeta: { flex: 1, minWidth: 0 },
  userName: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  userEmail: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  promptText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: "center",
    lineHeight: 19,
  },
});
