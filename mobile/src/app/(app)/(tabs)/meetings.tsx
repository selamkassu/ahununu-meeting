import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Users,
  Video,
  X,
} from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { meetingsApi } from "../../../api/meetings.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Avatar } from "../../../components/ui/Avatar";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS } from "../../../theme/tokens";
import type { MeetingListItem } from "../../../types";

const MEETINGS_PALETTE = {
  canvas: "#F6F4EE",
  surface: "#FFFFFF",
  border: "#E5E2D9",
  controlBorder: "#DEDAD0",
  divider: "#F0EDE5",
  brandTeal: "#0B7A6B",
  activeChipPine: "#08493F",
  dateTileBg: "#EAF4F1",
  dateTileInk: "#08574B",
  sectionHeaderInk: "#4A5957",
  ink: "#131D1B",
  inkBody: "#4D5754",
  inkMuted: "#6E7774",
  placeholder: "#737B78",
  resetRed: "#B3392F",
  cardPressed: "#FAF9F5",
  activeDeptBg: "#EDF7F5",
  defaultAvatarBg: "#132E52",
  forceBannerBg: "#FFF6E5",
  forceBannerBorder: "#F5E2BB",
  forceBannerInk: "#7A4B00",
} as const;

type StatusPillStyle = { bg: string; dot: string; text: string };

const STATUS_PILL_STYLES: Record<string, StatusPillStyle> = {
  PENDING_SIGNATURES: { bg: "#FCEBCB", dot: "#A86400", text: "#7A4B00" },
  IN_PROGRESS: { bg: "#FCEBCB", dot: "#C47F00", text: "#7A4B00" },
  POSTPONED: { bg: "#ECEAE2", dot: "#6E7774", text: "#4D4B44" },
  SCHEDULED: { bg: "#DDF1EC", dot: "#08574B", text: "#08574B" },
  READY_FOR_APPROVAL: { bg: "#E4ECF7", dot: "#1E4A80", text: "#1E4A80" },
  COMPLETED: { bg: "#DDF1EC", dot: "#0B7A6B", text: "#0B5E52" },
  APPROVED: { bg: "#DDF1EC", dot: "#0B7A6B", text: "#0B5E52" },
  CANCELLED: { bg: "#F8DEDA", dot: "#B3392F", text: "#A92B22" },
};

const PRIORITY_DOT_COLORS: Record<string, string> = {
  CRITICAL: "#B3392F",
  HIGH: "#D97706",
  MEDIUM: "#2563EB",
  LOW: "#6E7774",
};

function parseCalendarDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (isoMatch) {
    return new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatMeetingDateParts(dateStr?: string | null) {
  const d = parseCalendarDate(dateStr);
  if (!d) {
    return {
      sectionTitle: "UNDATED",
      monthShort: "—",
      dayNum: "--",
      weekdayShort: "—",
    };
  }
  return {
    sectionTitle: d
      .toLocaleDateString("en-US", { month: "long", year: "numeric" })
      .toUpperCase(),
    monthShort: d
      .toLocaleDateString("en-US", { month: "short" })
      .toUpperCase(),
    dayNum: String(d.getDate()),
    weekdayShort: d.toLocaleDateString("en-US", { weekday: "short" }),
  };
}

function groupMeetingsByMonth(items: MeetingListItem[]) {
  const sections: { title: string; data: MeetingListItem[] }[] = [];
  const byTitle = new Map<string, { title: string; data: MeetingListItem[] }>();
  for (const item of items) {
    const { sectionTitle } = formatMeetingDateParts(item.date);
    let group = byTitle.get(sectionTitle);
    if (!group) {
      group = { title: sectionTitle, data: [] };
      byTitle.set(sectionTitle, group);
      sections.push(group);
    }
    group.data.push(item);
  }
  return sections;
}

function formatPriorityLabel(priority: string): string {
  const lower = (priority || "LOW").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "PENDING_SIGNATURES", label: "Pending signatures" },
  { value: "READY_FOR_APPROVAL", label: "Ready approval" },
  { value: "APPROVED", label: "Approved" },
  { value: "FORCE_APPROVED", label: "Force approved" },
  { value: "COMPLETED", label: "Completed" },
  { value: "POSTPONED", label: "Postponed" },
  { value: "CANCELLED", label: "Cancelled" },
];

function MeetingsContent() {
  const { hasPermission } = useAuth();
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

  const sections = useMemo(
    () => groupMeetingsByMonth(filteredMeetings),
    [filteredMeetings]
  );

  const selectedDeptName =
    departments.find((d) => d.id === departmentId)?.name || "All Departments";

  const hasActiveFilters = Boolean(status || departmentId || q);

  return (
    <View style={styles.container}>
      {/* Search & Filters Header directly on cream canvas */}
      <View style={styles.filterHeader}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Search size={16} color={MEETINGS_PALETTE.inkMuted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search title, code, organizer"
              placeholderTextColor={MEETINGS_PALETTE.placeholder}
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {q ? (
              <Pressable
                onPress={() => setQ("")}
                hitSlop={8}
                accessibilityLabel="Clear search"
              >
                <X size={16} color={MEETINGS_PALETTE.inkMuted} />
              </Pressable>
            ) : null}
          </View>
          {canCreate ? (
            <Pressable
              onPress={() => router.push("/(app)/meetings/create")}
              accessibilityRole="button"
              accessibilityLabel="New Meeting"
              style={({ pressed }) => [
                styles.newBtn,
                pressed && styles.newBtnPressed,
              ]}
            >
              <Plus size={16} color={COLORS.white} />
              <Text style={styles.newBtnText}>New</Text>
            </Pressable>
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
              color={departmentId ? MEETINGS_PALETTE.brandTeal : MEETINGS_PALETTE.ink}
            />
            <Text
              style={[
                styles.deptBtnText,
                departmentId ? styles.deptBtnTextActive : undefined,
              ]}
              numberOfLines={1}
            >
              {selectedDeptName}
            </Text>
            <ChevronDown
              size={14}
              color={departmentId ? MEETINGS_PALETTE.brandTeal : MEETINGS_PALETTE.inkBody}
            />
          </Pressable>
          {hasActiveFilters ? (
            <Pressable
              onPress={() => {
                setStatus("");
                setDepartmentId("");
                setQ("");
              }}
              hitSlop={8}
              style={styles.clearAllBtn}
            >
              <Text style={styles.clearAllText}>Reset</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          style={styles.chipsScrollView}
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
          <ActivityIndicator size="large" color={MEETINGS_PALETTE.brandTeal} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
              }}
              tintColor={MEETINGS_PALETTE.brandTeal}
              colors={[MEETINGS_PALETTE.brandTeal]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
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
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text style={styles.monthSectionHeader}>{section.title}</Text>
          )}
          renderItem={({ item }) => {
            const statusTone =
              STATUS_PILL_STYLES[item.status] || STATUS_PILL_STYLES.POSTPONED;
            const priorityDotColor =
              PRIORITY_DOT_COLORS[item.priority] || PRIORITY_DOT_COLORS.LOW;
            const { monthShort, dayNum, weekdayShort } =
              formatMeetingDateParts(item.date);

            return (
              <Pressable
                onPress={() => router.push(`/(app)/meetings/${item.id}` as any)}
                style={({ pressed }) => [
                  styles.meetingCard,
                  pressed && styles.meetingCardPressed,
                ]}
              >
                <View style={styles.cardMain}>
                  {/* Row 1: Status dot-pill left | Borderless mono code right */}
                  <View style={styles.cardTop}>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: statusTone.bg },
                      ]}
                    >
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: statusTone.dot },
                        ]}
                      />
                      <Text
                        style={[styles.statusText, { color: statusTone.text }]}
                      >
                        {item.status.replace(/_/g, " ")}
                      </Text>
                    </View>
                    <Text style={styles.meetingCode}>{item.code}</Text>
                  </View>

                  {/* Row 2: Left Date Badge Tile + Right Meeting Details Stack */}
                  <View style={styles.cardBodyRow}>
                    <View style={styles.dateTile}>
                      <Text style={styles.dateTileMonth}>{monthShort}</Text>
                      <Text style={styles.dateTileDay}>{dayNum}</Text>
                    </View>

                    <View style={styles.detailsCol}>
                      <Text style={styles.meetingTitle} numberOfLines={2}>
                        {item.title}
                      </Text>

                      <Text style={styles.weekdayTimeText} numberOfLines={1}>
                        {weekdayShort} · {item.startTime} – {item.endTime}
                      </Text>

                      <View style={styles.metaLine}>
                        {item.location ? (
                          <>
                            <MapPin size={13} color={MEETINGS_PALETTE.brandTeal} />
                            <Text style={styles.locationText} numberOfLines={1}>
                              {item.location}
                            </Text>
                          </>
                        ) : item.onlineLink ? (
                          <>
                            <Video size={13} color={MEETINGS_PALETTE.brandTeal} />
                            <Text style={styles.locationText} numberOfLines={1}>
                              Online Session
                            </Text>
                          </>
                        ) : (
                          <>
                            <Building2 size={13} color={MEETINGS_PALETTE.brandTeal} />
                            <Text style={styles.locationText} numberOfLines={1}>
                              {item.department?.name}
                            </Text>
                          </>
                        )}
                      </View>
                    </View>
                  </View>
                </View>

                {item.forceApproved ? (
                  <View
                    style={styles.forceApprovedBanner}
                    testID={`force-approved-banner-${item.id}`}
                  >
                    <View style={styles.forceApprovedLeft}>
                      <ShieldCheck
                        size={15}
                        color={MEETINGS_PALETTE.forceBannerInk}
                        strokeWidth={2}
                      />
                      <Text style={styles.forceApprovedTitle} numberOfLines={1}>
                        Force approved
                      </Text>
                    </View>
                    <Text style={styles.forceApprovedSubtitle} numberOfLines={1}>
                      Signatures bypassed
                    </Text>
                  </View>
                ) : null}

                {/* Row 3: Two-line Organizer left | Dot priority + Participants + Chevron right */}
                <View style={styles.cardFooter}>
                  <View style={styles.organizerRow}>
                    <Avatar
                      name={item.organizer?.name || "O"}
                      color={
                        item.organizer?.avatarColor ||
                        MEETINGS_PALETTE.defaultAvatarBg
                      }
                      url={item.organizer?.avatarUrl}
                      size="md"
                    />
                    <View style={styles.organizerTextCol}>
                      <Text style={styles.organizerName} numberOfLines={1}>
                        {item.organizer?.name}
                      </Text>
                      <Text style={styles.organizerRole} numberOfLines={1}>
                        Organizer
                      </Text>
                    </View>
                  </View>

                  <View style={styles.footerRight}>
                    <View style={styles.priorityIndicator}>
                      <View
                        style={[
                          styles.priorityDot,
                          { backgroundColor: priorityDotColor },
                        ]}
                      />
                      <Text style={styles.priorityLabel}>
                        {formatPriorityLabel(item.priority)}
                      </Text>
                    </View>
                    <View style={styles.countsRow}>
                      <Users size={14} color={MEETINGS_PALETTE.inkMuted} />
                      <Text style={styles.countText}>
                        {item._count?.participants ?? 0}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={MEETINGS_PALETTE.inkMuted} />
                  </View>
                </View>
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
  container: {
    flex: 1,
    backgroundColor: MEETINGS_PALETTE.canvas,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: MEETINGS_PALETTE.canvas,
  },
  filterHeader: {
    backgroundColor: MEETINGS_PALETTE.canvas,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  searchBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: MEETINGS_PALETTE.surface,
    borderWidth: 1,
    borderColor: MEETINGS_PALETTE.controlBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: MEETINGS_PALETTE.ink,
    paddingVertical: 0,
    height: 42,
  },
  newBtn: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: MEETINGS_PALETTE.brandTeal,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexShrink: 0,
  },
  newBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  newBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
  deptFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    gap: 10,
  },
  deptBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: MEETINGS_PALETTE.controlBorder,
    backgroundColor: MEETINGS_PALETTE.surface,
    flexShrink: 1,
  },
  deptBtnActive: {
    borderColor: MEETINGS_PALETTE.brandTeal,
    backgroundColor: MEETINGS_PALETTE.activeDeptBg,
  },
  deptBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: MEETINGS_PALETTE.ink,
  },
  deptBtnTextActive: {
    color: MEETINGS_PALETTE.brandTeal,
  },
  clearAllBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  clearAllText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: MEETINGS_PALETTE.resetRed,
  },
  chipsScrollView: {
    flexGrow: 0,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: MEETINGS_PALETTE.controlBorder,
    backgroundColor: MEETINGS_PALETTE.surface,
  },
  chipActive: {
    backgroundColor: MEETINGS_PALETTE.activeChipPine,
    borderColor: MEETINGS_PALETTE.activeChipPine,
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: MEETINGS_PALETTE.ink,
  },
  chipTextActive: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 28,
  },
  monthSectionHeader: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: MEETINGS_PALETTE.sectionHeaderInk,
    marginTop: 8,
    marginBottom: 8,
  },
  emptyCard: {
    backgroundColor: MEETINGS_PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MEETINGS_PALETTE.border,
    overflow: "hidden",
  },
  meetingCard: {
    backgroundColor: MEETINGS_PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MEETINGS_PALETTE.border,
    overflow: "hidden",
    marginBottom: 12,
    shadowColor: COLORS.black,
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  cardMain: {
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 13,
    gap: 11,
  },
  meetingCardPressed: {
    backgroundColor: MEETINGS_PALETTE.cardPressed,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    letterSpacing: 0.2,
  },
  meetingCode: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: MEETINGS_PALETTE.inkBody,
    flexShrink: 0,
  },
  cardBodyRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  dateTile: {
    width: 54,
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: MEETINGS_PALETTE.dateTileBg,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  dateTileMonth: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    color: MEETINGS_PALETTE.dateTileInk,
  },
  dateTileDay: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    lineHeight: 24,
    color: MEETINGS_PALETTE.dateTileInk,
    fontVariant: ["tabular-nums"],
  },
  detailsCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  meetingTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    lineHeight: 21,
    color: MEETINGS_PALETTE.ink,
  },
  weekdayTimeText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 18,
    color: MEETINGS_PALETTE.ink,
  },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  locationText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: MEETINGS_PALETTE.inkBody,
    flex: 1,
  },
  forceApprovedBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: MEETINGS_PALETTE.forceBannerBg,
    borderTopWidth: 1,
    borderTopColor: MEETINGS_PALETTE.forceBannerBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  forceApprovedLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 1,
  },
  forceApprovedTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: MEETINGS_PALETTE.forceBannerInk,
  },
  forceApprovedSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: MEETINGS_PALETTE.forceBannerInk,
    flexShrink: 1,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: MEETINGS_PALETTE.divider,
    gap: 8,
  },
  organizerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  organizerTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  organizerName: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: MEETINGS_PALETTE.ink,
  },
  organizerRole: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: MEETINGS_PALETTE.inkMuted,
  },
  footerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  priorityIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  priorityDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  priorityLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: MEETINGS_PALETTE.ink,
  },
  countsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  countText: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: MEETINGS_PALETTE.inkBody,
  },
  deptItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: MEETINGS_PALETTE.border,
  },
  deptItemActive: {
    backgroundColor: MEETINGS_PALETTE.activeDeptBg,
    borderColor: MEETINGS_PALETTE.brandTeal,
  },
  deptItemText: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: MEETINGS_PALETTE.ink,
  },
  deptCode: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: MEETINGS_PALETTE.inkMuted,
  },
});
