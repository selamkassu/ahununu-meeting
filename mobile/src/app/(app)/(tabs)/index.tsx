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
import {
  AlertCircle,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Gavel,
  ListTodo,
  PenLine,
} from "lucide-react-native";
import { dashboardApi } from "../../../api/dashboard.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { AccountabilityCardList } from "../../../components/dashboard/AccountabilityCardList";
import { DashboardCharts } from "../../../components/dashboard/DashboardCharts";
import { StatCard } from "../../../components/dashboard/StatCard";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS, SPACING } from "../../../theme/tokens";
import { resolveNotificationLink } from "../../../utils/permissions";

const DASHBOARD_PALETTE = {
  canvas: "#F6F4EE",
  surface: "#FFFFFF",
  border: "#E5E2D9",
  ink: "#131D1B",
  muted: "#6E7774",
  bannerBg: "#FFF1D6",
  bannerBorder: "#F2C97D",
  bannerIconBg: "#F2B04A",
  bannerIconInk: "#2E1A00",
  bannerTitleInk: "#1B1406",
  bannerSubInk: "#6E5630",
  bannerCtaBg: "#8A4F00",
} as const;

function DashboardContent() {
  const { notifications, refresh: refreshNotifs } = useNotifications();

  const {
    data,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["dashboard", "stats"],
    queryFn: dashboardApi.getStats,
  });

  const pendingSignatures = notifications.filter(
    (n) => !n.isRead && n.type === "MEETING_SIGN_REQUEST"
  );

  const onRefresh = async () => {
    await Promise.all([refetch(), refreshNotifs()]);
  };

  if (isLoading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.errorWrap}>
        <Card style={styles.errorCard}>
          <Text style={styles.errorTitle}>Couldn't load the dashboard</Text>
          <Text style={styles.errorMsg}>
            {(error as Error)?.message || "Unexpected error loading dashboard metrics."}
          </Text>
          <Button variant="primary" compact onPress={() => refetch()}>
            Retry
          </Button>
        </Card>
      </View>
    );
  }

  const { cards, charts, accountability } = data;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={onRefresh}
          tintColor={COLORS.brand}
          colors={[COLORS.brand]}
        />
      }
    >
      {/* Urgent Signature Request Strip */}
      {pendingSignatures.length > 0 ? (
        <Pressable
          onPress={() => {
            const first = pendingSignatures[0];
            const route = resolveNotificationLink(first.link) ||
              (first.meetingId ? `/(app)/meetings/${first.meetingId}?tab=minutes` : "/(app)/notifications");
            router.push(route as any);
          }}
          style={styles.urgentBanner}
        >
          <View style={styles.urgentIconBox}>
            <PenLine size={18} color={DASHBOARD_PALETTE.bannerIconInk} />
          </View>
          <View style={styles.urgentTextCol}>
            <Text style={styles.urgentTitle}>
              {pendingSignatures.length} Signature Request
              {pendingSignatures.length > 1 ? "s" : ""} Pending
            </Text>
            <Text style={styles.urgentSub} numberOfLines={1}>
              Your signature is required
            </Text>
          </View>
          <View style={styles.urgentCtaBox}>
            <Text style={styles.urgentCta}>Sign</Text>
          </View>
        </Pressable>
      ) : null}

      {/* 8 KPI Cards (2-column compact horizontal split grid) */}
      <View style={styles.kpiGrid}>
        <View style={styles.gridRow}>
          <StatCard
            label="Total Meetings"
            value={cards.totalMeetings}
            icon={CalendarDays}
            tone="brand"
            hint="Organization total"
          />
          <StatCard
            label="Today's Meetings"
            value={cards.todaysMeetings}
            icon={CalendarClock}
            tone="info"
            hint="Active today"
          />
        </View>
        <View style={styles.gridRow}>
          <StatCard
            label="Upcoming Meetings"
            value={cards.upcomingMeetings}
            icon={CalendarCheck2}
            tone="lavender"
            hint="Scheduled next"
          />
          <StatCard
            label="Completed Meetings"
            value={cards.completedMeetings}
            icon={CheckCircle2}
            tone="pine"
            hint="Finished"
          />
        </View>
        <View style={styles.gridRow}>
          <StatCard
            label="Pending Action Items"
            value={cards.pendingActionItems}
            icon={ListTodo}
            tone="warning"
            hint="Awaiting delivery"
          />
          <StatCard
            label="Overdue Action Items"
            value={cards.overdueActionItems}
            icon={AlertCircle}
            tone="danger"
            hint="Requires attention"
          />
        </View>
        <View style={styles.gridRow}>
          <StatCard
            label="Completed Tasks"
            value={cards.completedActionItems}
            icon={Check}
            tone="mint"
            hint="Delivered"
          />
          <StatCard
            label="Pending Decisions"
            value={cards.pendingDecisions}
            icon={Gavel}
            tone="neutral"
            hint="Under review"
          />
        </View>
      </View>

      {/* 4 Charts */}
      <DashboardCharts charts={charts} />

      {/* Action & Accountability Feed */}
      <View style={styles.accountabilitySection}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Action & Accountability</Text>
          <Text style={styles.sectionSubtitle}>
            Responsible owners, target deadlines, and overdue items
          </Text>
        </View>
        <AccountabilityCardList items={accountability} inset={false} />
      </View>
    </ScrollView>
  );
}

export default function DashboardTab() {
  return (
    <PermissionGate permission="dashboard:view" resourceName="Dashboard">
      <DashboardContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DASHBOARD_PALETTE.canvas },
  content: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 12,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: DASHBOARD_PALETTE.canvas,
  },
  errorWrap: {
    flex: 1,
    justifyContent: "center",
    padding: SPACING.xl,
    backgroundColor: DASHBOARD_PALETTE.canvas,
  },
  errorCard: { padding: SPACING.xl, gap: SPACING.md, alignItems: "flex-start" },
  errorTitle: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.danger },
  errorMsg: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkBody },
  urgentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: DASHBOARD_PALETTE.bannerBg,
    borderWidth: 1,
    borderColor: DASHBOARD_PALETTE.bannerBorder,
    borderRadius: 16,
    padding: 14,
  },
  urgentIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: DASHBOARD_PALETTE.bannerIconBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  urgentTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  urgentTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    lineHeight: 18,
    color: DASHBOARD_PALETTE.bannerTitleInk,
  },
  urgentSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: DASHBOARD_PALETTE.bannerSubInk,
  },
  urgentCtaBox: {
    backgroundColor: DASHBOARD_PALETTE.bannerCtaBg,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    flexShrink: 0,
  },
  urgentCta: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.white,
  },
  kpiGrid: {
    gap: 10,
  },
  gridRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  accountabilitySection: {
    paddingTop: 6,
    gap: 12,
  },
  sectionHeader: {
    gap: 3,
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.3,
    color: DASHBOARD_PALETTE.ink,
  },
  sectionSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    color: DASHBOARD_PALETTE.muted,
  },
});
