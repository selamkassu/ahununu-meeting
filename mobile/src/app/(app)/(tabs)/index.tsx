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
  AlertOctagon,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Gavel,
  ListChecks,
  ListTodo,
  Signature,
} from "lucide-react-native";
import { dashboardApi } from "../../../api/dashboard.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { AccountabilityCardList } from "../../../components/dashboard/AccountabilityCardList";
import { DashboardCharts } from "../../../components/dashboard/DashboardCharts";
import { StatCard } from "../../../components/dashboard/StatCard";
import { Button } from "../../../components/ui/Button";
import { Card, CardHeader } from "../../../components/ui/Card";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import { resolveNotificationLink } from "../../../utils/permissions";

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
      {/* Signature Focal Element: Urgent Signature Request Strip */}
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
            <Signature size={18} color={COLORS.warningText} />
          </View>
          <View style={styles.urgentTextCol}>
            <Text style={styles.urgentTitle}>
              {pendingSignatures.length} Signature Request
              {pendingSignatures.length > 1 ? "s" : ""} Pending
            </Text>
            <Text style={styles.urgentSub} numberOfLines={1}>
              {pendingSignatures[0].message}
            </Text>
          </View>
          <Text style={styles.urgentCta}>Sign</Text>
        </Pressable>
      ) : null}

      {/* 8 KPI Cards (2-column grid matching web Dashboard) */}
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
          tone="info"
          hint="Scheduled next"
        />
        <StatCard
          label="Completed Meetings"
          value={cards.completedMeetings}
          icon={CheckCircle2}
          tone="brand"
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
          icon={AlertOctagon}
          tone="danger"
          hint="Requires attention"
        />
      </View>
      <View style={styles.gridRow}>
        <StatCard
          label="Completed Tasks"
          value={cards.completedActionItems}
          icon={ListChecks}
          tone="accent"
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

      {/* 4 Charts */}
      <DashboardCharts charts={charts} />

      {/* Action & Accountability Feed */}
      <Card>
        <CardHeader
          title="Action & Accountability"
          subtitle="Responsible owners, target deadlines, and overdue items"
        />
        <AccountabilityCardList items={accountability} />
      </Card>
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
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
  },
  errorWrap: {
    flex: 1,
    justifyContent: "center",
    padding: SPACING.xl,
    backgroundColor: COLORS.canvas,
  },
  errorCard: { padding: SPACING.xl, gap: SPACING.md, alignItems: "flex-start" },
  errorTitle: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.danger },
  errorMsg: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkBody },
  urgentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  urgentIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    backgroundColor: "rgba(217, 119, 6, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  urgentTextCol: { flex: 1, minWidth: 0 },
  urgentTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.warningText },
  urgentSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.warningText },
  urgentCta: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.white,
    backgroundColor: COLORS.warning,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.md,
    overflow: "hidden",
  },
  gridRow: {
    flexDirection: "row",
    gap: SPACING.md,
  },
});
