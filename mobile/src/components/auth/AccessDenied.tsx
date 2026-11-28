import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldOff } from "lucide-react-native";
import { router } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { getDefaultHomeRoute } from "../../utils/permissions";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

export function AccessDenied({
  permission,
  resourceName,
}: {
  permission?: string;
  resourceName?: string;
}) {
  const { hasPermission } = useAuth();

  return (
    <View style={styles.wrap}>
      <Card style={styles.card}>
        <View style={styles.iconWrap}>
          <ShieldOff size={28} color={COLORS.danger} />
        </View>
        <Text style={styles.title}>Access Restricted</Text>
        <Text style={styles.body}>
          Your current role does not include permission to view{" "}
          {resourceName || "this section"}.
        </Text>
        {permission ? (
          <View style={styles.permChip}>
            <Text style={styles.permText}>{permission}</Text>
          </View>
        ) : null}
        <Button
          variant="primary"
          onPress={() => router.replace(getDefaultHomeRoute(hasPermission) as any)}
        >
          Go to Permitted Home
        </Button>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    justifyContent: "center",
    padding: SPACING.xl,
  },
  card: {
    padding: SPACING.xl,
    alignItems: "center",
    gap: SPACING.md,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: RADII.full,
    backgroundColor: COLORS.dangerBg,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.ink,
  },
  body: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    color: COLORS.inkMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  permChip: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  permText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.inkSecondary,
  },
});
