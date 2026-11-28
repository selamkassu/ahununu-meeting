import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Building2,
  Calendar,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Users,
  Video,
  X,
} from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { meetingsApi } from "../../../api/meetings.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Avatar } from "../../../components/ui/Avatar";
import {
  ForceApprovedBadge,
  PriorityBadge,
  StatusBadge,
} from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { CodeChip } from "../../../components/ui/CodeChip";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import { formatShortDate } from "../../../utils/formatters";
import { canEditMeetingRecord } from "../../../utils/permissions";

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "PENDING_SIGNATURES", label: "Pending Sign" },
  { value: "READY_FOR_APPROVAL", label: "Ready Approval" },
  { value: "APPROVED", label: "Approved" },
  { value: "FORCE_APPROVED", label: "Force Approved" },
  { value: "COMPLETED", label: "Completed" },
  { value: "POSTPONED", label: "Postponed" },
  { value: "CANCELLED", label: "Cancelled" },
];

function MeetingsContent() {
  const { user, hasPermission } = useAuth();
  const [status, setStatus] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [q, setQ] = useState("");
  const [deptSheetOpen, setDeptSheetOpen] = useState(false);

  const canCreate = hasPermission("meetings:create");

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: adminApi.listDepartments,
  });

  const {
    data: meetings = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["meetings", status, departmentId, q],
    queryFn: () => meetingsApi.list({ status, departmentId, q }),
  });

  const filteredMeetings = useMemo(() => {
    if (status === "FORCE_APPROVED") {
      return meetings.filter((m) => m.forceApproved);
    }
    return meetings;
  }, [meetings, status]);

  const selectedDeptName =
    departments.find((d) => d.id === departmentId)?.name || "All Departments";

  return (
    <View style={styles.container}>
      {/* Search & Filters Header */}
      <View style={styles.filterHeader}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Search size={16} color={COLORS.inkSubtle} />
            <Input
              value={q}
              onChangeText={setQ}
              placeholder="Search title, code, organizer..."
              style={styles.searchInput}
              autoCapitalize="none"
            />
            {q ? (
              <Pressable onPress={() => setQ("")} hitSlop={8}>
                <X size={16} color={COLORS.inkSubtle} />
              </Pressable>
            ) : null}
          </View>
          {canCreate ? (
            <Button
              variant="primary"
              compact
              onPress={() => router.push("/(app)/meetings/create")}
              icon={<Plus size={16} color={COLORS.white} />}
            >
              New
            </Button>
          ) : null}
        </View>

        <View style={styles.deptFilterRow}>
          <Pressable
            onPress={() => setDeptSheetOpen(true)}
            style={[
              styles.deptBtn,
              departmentId ? styles.deptBtnActive : undefined,
            ]}
          >
            <Building2
              size={14}
              color={departmentId ? COLORS.brand : COLORS.inkMuted}
            />
            <Text
              style={[
                styles.deptBtnText,
                departmentId ? { color: COLORS.brand } : undefined,
              ]}
              numberOfLines={1}
            >
              {selectedDeptName}
            </Text>
          </Pressable>
          {(status || departmentId || q) ? (
            <Pressable
              onPress={() => {
                setStatus("");
                setDepartmentId("");
                setQ("");
              }}
              style={styles.clearAllBtn}
            >
              <Text style={styles.clearAllText}>Reset</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          {STATUS_FILTERS.map((f) => {
            const active = status === f.value;
            return (
              <Pressable
                key={f.value || "all"}
                onPress={() => setStatus(f.value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && meetings.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.brand} />
        </View>
      ) : (
        <FlatList
          data={filteredMeetings}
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
                title="No meetings match your filters"
                description="Create a new meeting or clear your current search filters."
                action={
                  canCreate ? (
                    <Button
                      variant="primary"
                      compact
                      onPress={() => router.push("/(app)/meetings/create")}
                    >
                      Schedule Meeting
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          }
          renderItem={({ item }) => {
            const editable = canEditMeetingRecord(item, user, hasPermission);
            return (
              <Pressable
                onPress={() => router.push(`/(app)/meetings/${item.id}` as any)}
              >
                <Card style={styles.meetingCard}>
                  <View style={styles.cardTop}>
                    <CodeChip>{item.code}</CodeChip>
                    <PriorityBadge priority={item.priority} />
                    <StatusBadge status={item.status} />
                    {item.forceApproved ? <ForceApprovedBadge /> : null}
                  </View>

                  <Text style={styles.meetingTitle} numberOfLines={2}>
                    {item.title}
                  </Text>

                  <View style={styles.metaLine}>
                    <Calendar size={13} color={COLORS.brand} />
                    <Text style={styles.metaText}>
                      {formatShortDate(item.date)} · {item.startTime}–{item.endTime}
                    </Text>
                  </View>

                  <View style={styles.metaLine}>
                    {item.location ? (
                      <>
                        <MapPin size={13} color={COLORS.inkMuted} />
                        <Text style={styles.metaText} numberOfLines={1}>
                          {item.location}
                        </Text>
                      </>
                    ) : item.onlineLink ? (
                      <>
                        <Video size={13} color={COLORS.brand} />
                        <Text style={styles.metaText}>Online Session</Text>
                      </>
                    ) : (
                      <>
                        <Clock size={13} color={COLORS.inkMuted} />
                        <Text style={styles.metaText}>{item.department?.name}</Text>
                      </>
                    )}
                  </View>

                  <View style={styles.cardFooter}>
                    <View style={styles.organizerRow}>
                      <Avatar
                        name={item.organizer?.name || "O"}
                        color={item.organizer?.avatarColor}
                        url={item.organizer?.avatarUrl}
                        size="xs"
                      />
                      <Text style={styles.organizerName} numberOfLines={1}>
                        {item.organizer?.name}
                      </Text>
                    </View>
                    <View style={styles.countsRow}>
                      <Users size={13} color={COLORS.inkMuted} />
                      <Text style={styles.countText}>
                        {item._count?.participants ?? 0}
                      </Text>
                      {editable ? (
                        <Pressable
                          onPress={() =>
                            router.push(`/(app)/meetings/create?id=${item.id}` as any)
                          }
                          hitSlop={8}
                          style={styles.editIconBtn}
                        >
                          <Pencil size={14} color={COLORS.brand} />
                        </Pressable>
                      ) : null}
                      <ChevronRight size={16} color={COLORS.inkSubtle} />
                    </View>
                  </View>
                </Card>
              </Pressable>
            );
          }}
        />
      )}

      {/* Department Picker Sheet */}
      <ModalSheet
        open={deptSheetOpen}
        onClose={() => setDeptSheetOpen(false)}
        title="Filter by Department"
      >
        <Pressable
          onPress={() => {
            setDepartmentId("");
            setDeptSheetOpen(false);
          }}
          style={[styles.deptItem, !departmentId && styles.deptItemActive]}
        >
          <Text style={styles.deptItemText}>All Departments</Text>
        </Pressable>
        {departments.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => {
              setDepartmentId(d.id);
              setDeptSheetOpen(false);
            }}
            style={[
              styles.deptItem,
              departmentId === d.id && styles.deptItemActive,
            ]}
          >
            <Text style={styles.deptItemText}>{d.name}</Text>
            <Text style={styles.deptCode}>{d.code}</Text>
          </Pressable>
        ))}
      </ModalSheet>
    </View>
  );
}

export default function MeetingsTab() {
  return (
    <PermissionGate permission="meetings:view" resourceName="Meetings Directory">
      <MeetingsContent />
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
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    gap: 10,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  searchBox: {
    flex: 1,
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
  deptFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.lg,
    gap: 8,
  },
  deptBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexShrink: 1,
  },
  deptBtnActive: {
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brandSoft,
  },
  deptBtnText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkBody },
  clearAllBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  clearAllText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.danger },
  chipsScroll: { paddingHorizontal: SPACING.lg, gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipActive: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
  },
  chipText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkBody },
  chipTextActive: { fontFamily: FONTS.bold, color: COLORS.white },
  listContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  meetingCard: { padding: SPACING.md + 2, gap: 8 },
  cardTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  meetingTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink, lineHeight: 20 },
  metaLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkMuted, flex: 1 },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    marginTop: 2,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  organizerRow: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 },
  organizerName: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkSecondary, flex: 1 },
  countsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  countText: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkMuted },
  editIconBtn: {
    padding: 5,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.brandSoft,
    marginLeft: 4,
  },
  deptItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deptItemActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  deptItemText: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.ink },
  deptCode: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkMuted },
});
