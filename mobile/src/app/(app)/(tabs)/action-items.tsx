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
import { Building2, Search, X } from "lucide-react-native";
import { actionItemsApi } from "../../../api/actionItems.api";
import { adminApi } from "../../../api/admin.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { AccountabilityCardList } from "../../../components/dashboard/AccountabilityCardList";
import { Card } from "../../../components/ui/Card";
import { Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import type { Priority } from "../../../types";

type QuickTab = "all" | "mine" | "in_progress" | "overdue" | "completed";

const QUICK_TABS: { key: QuickTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "in_progress", label: "In Progress" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
];

const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

function ActionItemsContent() {
  const [activeTab, setActiveTab] = useState<QuickTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [priority, setPriority] = useState("");
  const [deptModalOpen, setDeptModalOpen] = useState(false);

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: adminApi.listDepartments,
  });

  const {
    data: items = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["actionItems", activeTab, departmentId, priority],
    queryFn: () =>
      actionItemsApi.list({
        mine: activeTab === "mine",
        overdue: activeTab === "overdue",
        status:
          activeTab === "in_progress"
            ? "IN_PROGRESS"
            : activeTab === "completed"
              ? "COMPLETED"
              : undefined,
        departmentId: departmentId || undefined,
        priority: priority || undefined,
      }),
  });

  const displayedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.code.toLowerCase().includes(q) ||
        (i.description || "").toLowerCase().includes(q) ||
        (i.meeting?.code || "").toLowerCase().includes(q) ||
        (i.assignedTo?.name || "").toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const metrics = useMemo(() => {
    const total = items.length;
    const overdue = items.filter((i) => i.overdue && i.status !== "COMPLETED").length;
    const completed = items.filter((i) => i.status === "COMPLETED").length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, overdue, completed, rate };
  }, [items]);

  const selectedDeptName =
    departments.find((d) => d.id === departmentId)?.name || "All Departments";

  return (
    <View style={styles.container}>
      <View style={styles.filterHeader}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.inkSubtle} />
          <Input
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by task, code, assignee..."
            style={styles.searchInput}
            autoCapitalize="none"
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <X size={16} color={COLORS.inkSubtle} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScroll}
        >
          {QUICK_TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setActiveTab(t.key)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScroll}
        >
          <Pressable
            onPress={() => setDeptModalOpen(true)}
            style={[styles.subFilter, Boolean(departmentId) && styles.subFilterActive]}
          >
            <Building2
              size={13}
              color={departmentId ? COLORS.brand : COLORS.inkMuted}
            />
            <Text style={styles.subFilterText}>{selectedDeptName}</Text>
          </Pressable>
          {PRIORITIES.map((p) => {
            const active = priority === p;
            return (
              <Pressable
                key={p}
                onPress={() => setPriority(active ? "" : p)}
                style={[styles.subFilter, active && styles.subFilterActive]}
              >
                <Text
                  style={[
                    styles.subFilterText,
                    active && { color: COLORS.brand, fontFamily: FONTS.bold },
                  ]}
                >
                  {p}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.brand} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => { void refetch(); }}
              tintColor={COLORS.brand}
              colors={[COLORS.brand]}
            />
          }
        >
          {/* Pulse Strip */}
          <View style={styles.pulseRow}>
            <Card style={styles.pulseCard}>
              <Text style={styles.pulseVal}>{metrics.total}</Text>
              <Text style={styles.pulseLbl}>Total</Text>
            </Card>
            <Card style={styles.pulseCard}>
              <Text style={[styles.pulseVal, { color: COLORS.danger }]}>
                {metrics.overdue}
              </Text>
              <Text style={styles.pulseLbl}>Overdue</Text>
            </Card>
            <Card style={styles.pulseCard}>
              <Text style={[styles.pulseVal, { color: COLORS.success }]}>
                {metrics.rate}%
              </Text>
              <Text style={styles.pulseLbl}>Done</Text>
            </Card>
          </View>

          <Card>
            <AccountabilityCardList items={displayedItems} />
          </Card>
        </ScrollView>
      )}

      <ModalSheet
        open={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title="Filter by Department"
      >
        <Pressable
          onPress={() => {
            setDepartmentId("");
            setDeptModalOpen(false);
          }}
          style={[styles.deptRow, !departmentId && styles.deptRowActive]}
        >
          <Text style={styles.deptTitle}>All Departments</Text>
        </Pressable>
        {departments.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => {
              setDepartmentId(d.id);
              setDeptModalOpen(false);
            }}
            style={[
              styles.deptRow,
              departmentId === d.id && styles.deptRowActive,
            ]}
          >
            <Text style={styles.deptTitle}>{d.name}</Text>
          </Pressable>
        ))}
      </ModalSheet>
    </View>
  );
}

export default function ActionItemsTab() {
  return (
    <PermissionGate permission="action_items:view" resourceName="Action Items">
      <ActionItemsContent />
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
    paddingVertical: SPACING.md,
    gap: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: SPACING.lg,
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
  tabsScroll: { paddingHorizontal: SPACING.lg, gap: 8 },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  pillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  pillText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkBody },
  pillTextActive: { fontFamily: FONTS.bold, color: COLORS.white },
  subFilter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  subFilterActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  subFilterText: { fontFamily: FONTS.medium, fontSize: 11.5, color: COLORS.inkMuted },
  scrollContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  pulseRow: { flexDirection: "row", gap: SPACING.sm },
  pulseCard: { flex: 1, padding: SPACING.md, alignItems: "center", gap: 2 },
  pulseVal: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.ink },
  pulseLbl: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.inkMuted },
  deptRow: {
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deptRowActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  deptTitle: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.ink },
});
