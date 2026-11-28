import React from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Printer } from "lucide-react-native";
import { meetingsApi } from "../../api/meetings.api";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { RichTextViewer } from "../../components/meetings/RichTextViewer";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { CodeChip } from "../../components/ui/CodeChip";
import { EmptyState } from "../../components/ui/EmptyState";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, SPACING } from "../../theme/tokens";
import { exportAllMinutesPdf } from "../../utils/exportReport";
import { formatShortDate } from "../../utils/formatters";

function MinutesOverviewContent() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canExport =
    hasPermission("reports:export") || hasPermission("ADMIN_OVERRIDE");

  const {
    data: items = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["minutes", "recent"],
    queryFn: meetingsApi.getRecentMinutesOverview,
  });

  if (isLoading && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => { void refetch(); }}
          tintColor={COLORS.brand}
          colors={[COLORS.brand]}
        />
      }
    >
      {canExport && items.length > 0 ? (
        <View style={styles.exportRow}>
          <Button
            variant="secondary"
            compact
            onPress={() =>
              exportAllMinutesPdf(items).catch((e) => showToast(e.message, "error"))
            }
            icon={<Printer size={14} color={COLORS.brand} />}
          >
            Export All Minutes (PDF)
          </Button>
        </View>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <EmptyState
            title="No meeting minutes recorded"
            description="Minutes written inside meetings will appear here."
          />
        </Card>
      ) : (
        items.map((m) => (
          <Card key={m.id} style={styles.card}>
            <Pressable
              onPress={() =>
                router.push(`/(app)/meetings/${m.meeting.id}?tab=minutes` as any)
              }
              style={styles.header}
            >
              <CodeChip>{m.meeting.code}</CodeChip>
              <Text style={styles.title}>{m.meeting.title}</Text>
              <Text style={styles.meta}>
                {formatShortDate(m.meeting.date)} · {m.meeting.department?.name} · Recorded by{" "}
                {m.recordedBy.name}
              </Text>
            </Pressable>
            <RichTextViewer content={m.content} />
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export default function MinutesOverviewScreen() {
  return (
    <PermissionGate permission="minutes:view" resourceName="Meeting Minutes">
      <MinutesOverviewContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  exportRow: { flexDirection: "row", justifyContent: "flex-end" },
  card: { padding: SPACING.lg, gap: SPACING.md },
  header: {
    gap: 4,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSubtle,
  },
  title: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  meta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
});
