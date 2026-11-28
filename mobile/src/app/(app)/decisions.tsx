import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ExternalLink, Lock, Search, X } from "lucide-react-native";
import { meetingsApi } from "../../api/meetings.api";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { StatusBadge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { CodeChip } from "../../components/ui/CodeChip";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/FormInput";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { isLockedMeeting, type DecisionStatus } from "../../types";
import { formatShortDate } from "../../utils/formatters";
import { canEditDecisionRecord } from "../../utils/permissions";

const STATUSES: { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "IMPLEMENTED", label: "Implemented" },
  { value: "REVERSED", label: "Reversed" },
];

function DecisionsContent() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  const {
    data: items = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["decisions", status],
    queryFn: () => meetingsApi.getAllDecisionsOverview(status || undefined),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.description || "").toLowerCase().includes(q) ||
        d.meeting.title.toLowerCase().includes(q) ||
        d.meeting.code.toLowerCase().includes(q)
    );
  }, [items, search]);

  const updateStatus = async (id: string, nextStatus: DecisionStatus) => {
    try {
      await meetingsApi.updateDecision(id, { status: nextStatus });
      await queryClient.invalidateQueries({ queryKey: ["decisions"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      showToast("Decision status updated.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to update decision.", "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterHeader}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.inkSubtle} />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search decisions, codes, meetings..."
            style={styles.searchInput}
            autoCapitalize="none"
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <X size={16} color={COLORS.inkSubtle} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.pillRow}>
          {STATUSES.map((s) => {
            const active = status === s.value;
            return (
              <Pressable
                key={s.value || "all"}
                onPress={() => setStatus(s.value)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.brand} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => { void refetch(); }}
              tintColor={COLORS.brand}
              colors={[COLORS.brand]}
            />
          }
          ListEmptyComponent={
            <Card>
              <EmptyState
                title="No decisions found"
                description="Logged meeting decisions appear here."
              />
            </Card>
          }
          renderItem={({ item }) => {
            const locked = isLockedMeeting(item.meeting?.status);
            const editable = canEditDecisionRecord(item, user, hasPermission);
            return (
              <Card style={styles.card}>
                <View style={styles.rowBetween}>
                  <CodeChip>{item.code}</CodeChip>
                  <View style={styles.rowGap}>
                    {locked ? <Lock size={13} color={COLORS.inkSubtle} /> : null}
                    <StatusBadge status={item.status} />
                  </View>
                </View>

                <Text style={styles.title}>{item.title}</Text>
                {item.description ? (
                  <Text style={styles.desc}>{item.description}</Text>
                ) : null}

                <Pressable
                  onPress={() =>
                    router.push(`/(app)/meetings/${item.meeting.id}?tab=decisions` as any)
                  }
                  style={styles.meetingLink}
                >
                  <Text style={styles.meetingLinkText} numberOfLines={1}>
                    {item.meeting.code} · {item.meeting.title} ({formatShortDate(item.decisionDate)})
                  </Text>
                  <ExternalLink size={13} color={COLORS.brand} />
                </Pressable>

                {editable ? (
                  <View style={styles.statusRow}>
                    {(["OPEN", "IMPLEMENTED", "REVERSED"] as DecisionStatus[]).map(
                      (st) => (
                        <Pressable
                          key={st}
                          onPress={() => updateStatus(item.id, st)}
                          style={[
                            styles.miniChip,
                            item.status === st && styles.miniChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              item.status === st && styles.miniChipTextActive,
                            ]}
                          >
                            {st}
                          </Text>
                        </Pressable>
                      )
                    )}
                  </View>
                ) : null}
              </Card>
            );
          }}
        />
      )}
    </View>
  );
}

export default function DecisionsScreen() {
  return (
    <PermissionGate permission="decisions:view" resourceName="Decisions Registry">
      <DecisionsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  filterHeader: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 40,
  },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    minHeight: 38,
  },
  pillRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  pillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  pillText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkBody },
  pillTextActive: { fontFamily: FONTS.bold, color: COLORS.white },
  listContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  card: { padding: SPACING.lg, gap: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  desc: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkBody, lineHeight: 19 },
  meetingLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 4,
  },
  meetingLinkText: { flex: 1, fontFamily: FONTS.medium, fontSize: 12, color: COLORS.brand },
  statusRow: { flexDirection: "row", gap: 8, paddingTop: 6 },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  miniChipActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  miniChipText: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.inkMuted },
  miniChipTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
});
