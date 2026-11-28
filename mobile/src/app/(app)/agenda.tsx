import React, { useMemo } from "react";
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
import { meetingsApi } from "../../api/meetings.api";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { Card } from "../../components/ui/Card";
import { CodeChip } from "../../components/ui/CodeChip";
import { EmptyState } from "../../components/ui/EmptyState";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { AgendaOverviewItem } from "../../types";
import { formatShortDate } from "../../utils/formatters";

function AgendaOverviewContent() {
  const {
    data: items = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["agenda", "upcoming"],
    queryFn: meetingsApi.getUpcomingAgendaOverview,
  });

  const groups = useMemo(() => {
    const map: Record<string, AgendaOverviewItem[]> = {};
    for (const item of items) {
      const k = item.meeting.id;
      (map[k] ||= []).push(item);
    }
    return Object.values(map);
  }, [items]);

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
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            title="No upcoming agenda items"
            description="Topics added to scheduled meetings appear here."
          />
        </Card>
      ) : (
        groups.map((group) => (
          <Card key={group[0].meeting.id} style={styles.card}>
            <Pressable
              onPress={() =>
                router.push(`/(app)/meetings/${group[0].meeting.id}?tab=agenda` as any)
              }
              style={styles.header}
            >
              <CodeChip>{group[0].meeting.code}</CodeChip>
              <Text style={styles.meetingTitle}>{group[0].meeting.title}</Text>
              <Text style={styles.meetingMeta}>
                {formatShortDate(group[0].meeting.date)} ·{" "}
                {group[0].meeting.department.name}
              </Text>
            </Pressable>

            <View style={styles.topicList}>
              {group
                .slice()
                .sort((a, b) => a.order - b.order)
                .map((topic, idx) => (
                  <View key={topic.id} style={styles.topicRow}>
                    <View style={styles.numCircle}>
                      <Text style={styles.numText}>{idx + 1}</Text>
                    </View>
                    <View style={styles.topicMeta}>
                      <Text style={styles.topicTitle}>{topic.title}</Text>
                      <Text style={styles.topicSub}>
                        {topic.presenter ? `${topic.presenter} · ` : ""}
                        {topic.durationMin} min
                      </Text>
                    </View>
                  </View>
                ))}
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export default function AgendaOverviewScreen() {
  return (
    <PermissionGate permission="agenda:view" resourceName="Agenda Overview">
      <AgendaOverviewContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  card: { padding: SPACING.lg, gap: SPACING.md },
  header: { gap: 4, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceSubtle, paddingBottom: 10 },
  meetingTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  meetingMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  topicList: { gap: 10 },
  topicRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  numCircle: {
    width: 24,
    height: 24,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  numText: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.inkSecondary },
  topicMeta: { flex: 1 },
  topicTitle: { fontFamily: FONTS.medium, fontSize: 13.5, color: COLORS.ink },
  topicSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
});
