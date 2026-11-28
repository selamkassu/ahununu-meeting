import React, { useMemo, useState } from "react";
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
import { ChevronLeft, ChevronRight, Clock } from "lucide-react-native";
import { meetingsApi } from "../../../api/meetings.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { PriorityBadge, StatusBadge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card, CardHeader } from "../../../components/ui/Card";
import { CodeChip } from "../../../components/ui/CodeChip";
import { EmptyState } from "../../../components/ui/EmptyState";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import type { MeetingListItem } from "../../../types";
import { formatFullDate } from "../../../utils/formatters";

function getPriorityDotColor(priority: string): string {
  switch (priority) {
    case "CRITICAL":
      return COLORS.danger;
    case "HIGH":
      return COLORS.warning;
    case "MEDIUM":
      return COLORS.brand;
    default:
      return COLORS.inkSubtle;
  }
}

function CalendarContent() {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d;
  });
  const [selectedDayStr, setSelectedDayStr] = useState(() =>
    new Date().toDateString()
  );

  const {
    data: meetings = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["meetings", "calendar"],
    queryFn: () => meetingsApi.list(),
  });

  const byDay = useMemo(() => {
    const map = new Map<string, MeetingListItem[]>();
    for (const m of meetings) {
      const key = new Date(m.date).toDateString();
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return map;
  }, [meetings]);

  const weeks = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    const days: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      days.push(d);
    }
    const rows: Date[][] = [];
    for (let i = 0; i < 6; i++) rows.push(days.slice(i * 7, i * 7 + 7));
    return rows;
  }, [cursor]);

  const monthLabel = cursor.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const todayStr = new Date().toDateString();
  const dayMeetings = byDay.get(selectedDayStr) || [];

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
      <Card>
        <CardHeader
          title={monthLabel}
          subtitle="Tap a day to view scheduled meetings"
          action={
            <View style={styles.navBtns}>
              <Pressable
                onPress={() =>
                  setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))
                }
                style={styles.iconNavBtn}
              >
                <ChevronLeft size={17} color={COLORS.inkSecondary} />
              </Pressable>
              <Button
                variant="secondary"
                compact
                onPress={() => {
                  const now = new Date();
                  setSelectedDayStr(now.toDateString());
                  setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
              >
                Today
              </Button>
              <Pressable
                onPress={() =>
                  setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))
                }
                style={styles.iconNavBtn}
              >
                <ChevronRight size={17} color={COLORS.inkSecondary} />
              </Pressable>
            </View>
          }
        />

        {/* Weekday headers */}
        <View style={styles.weekRow}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <Text key={d} style={styles.weekLabel}>
              {d}
            </Text>
          ))}
        </View>

        {/* Calendar Grid */}
        {isLoading && meetings.length === 0 ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="small" color={COLORS.brand} />
          </View>
        ) : (
          <View>
            {weeks.map((row, rIdx) => (
              <View key={rIdx} style={styles.dayRow}>
                {row.map((day, dIdx) => {
                  const key = day.toDateString();
                  const inMonth = day.getMonth() === cursor.getMonth();
                  const isToday = key === todayStr;
                  const isSelected = key === selectedDayStr;
                  const items = byDay.get(key) || [];

                  return (
                    <Pressable
                      key={dIdx}
                      onPress={() => setSelectedDayStr(key)}
                      style={[
                        styles.dayCell,
                        !inMonth && styles.outMonthCell,
                        isSelected && styles.selectedCell,
                      ]}
                    >
                      <View
                        style={[
                          styles.dayNumCircle,
                          isToday && styles.todayCircle,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayNumText,
                            !inMonth && { color: COLORS.inkSubtle },
                            isToday && { color: COLORS.white, fontFamily: FONTS.bold },
                          ]}
                        >
                          {day.getDate()}
                        </Text>
                      </View>
                      <View style={styles.dotsRow}>
                        {items.slice(0, 3).map((m) => (
                          <View
                            key={m.id}
                            style={[
                              styles.dot,
                              { backgroundColor: getPriorityDotColor(m.priority) },
                            ]}
                          />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Selected Day Agenda */}
      <Card>
        <CardHeader
          title={formatFullDate(new Date(selectedDayStr))}
          subtitle={`${dayMeetings.length} meeting${dayMeetings.length === 1 ? "" : "s"}`}
        />
        {dayMeetings.length === 0 ? (
          <EmptyState
            title="No meetings on this day"
            description="Select another highlighted date or schedule a meeting from the Meetings tab."
          />
        ) : (
          <View style={styles.dayList}>
            {dayMeetings.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => router.push(`/(app)/meetings/${m.id}` as any)}
                style={styles.meetingItem}
              >
                <View style={styles.itemTop}>
                  <CodeChip>{m.code}</CodeChip>
                  <PriorityBadge priority={m.priority} />
                  <StatusBadge status={m.status} />
                </View>
                <Text style={styles.itemTitle}>{m.title}</Text>
                <View style={styles.itemMeta}>
                  <Clock size={12} color={COLORS.inkMuted} />
                  <Text style={styles.itemMetaText}>
                    {m.startTime} – {m.endTime} · {m.department?.name}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </Card>
    </ScrollView>
  );
}

export default function CalendarTab() {
  return (
    <PermissionGate permission="meetings:view" resourceName="Calendar">
      <CalendarContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  navBtns: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconNavBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surface,
  },
  weekRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSubtle,
    paddingVertical: 8,
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.inkSubtle,
    textTransform: "uppercase",
  },
  loaderBox: { paddingVertical: 40, alignItems: "center" },
  dayRow: { flexDirection: "row" },
  dayCell: {
    flex: 1,
    minHeight: 52,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.surfaceSubtle,
    alignItems: "center",
    paddingVertical: 6,
    gap: 5,
    backgroundColor: COLORS.surface,
  },
  outMonthCell: { backgroundColor: COLORS.canvas },
  selectedCell: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  dayNumCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  todayCircle: { backgroundColor: COLORS.brand },
  dayNumText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.ink },
  dotsRow: { flexDirection: "row", gap: 3, minHeight: 6 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dayList: { padding: SPACING.md, gap: SPACING.sm },
  meetingItem: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 6,
    backgroundColor: COLORS.surface,
  },
  itemTop: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  itemTitle: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.ink },
  itemMeta: { flexDirection: "row", alignItems: "center", gap: 5 },
  itemMetaText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
});
