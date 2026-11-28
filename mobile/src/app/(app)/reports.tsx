import React from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react-native";
import { dashboardApi } from "../../api/dashboard.api";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { Logo } from "../../components/ui/Logo";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import {
  exportDepartmentPerformanceExcel,
  exportDepartmentPerformancePdf,
} from "../../utils/exportReport";

function ReportsContent() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canExport =
    hasPermission("reports:export") || hasPermission("ADMIN_OVERRIDE");

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["dashboard", "stats"],
    queryFn: dashboardApi.getStats,
  });

  if (isLoading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  if (!data) return null;
  const { cards, charts } = data;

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
      {/* Brand Report Banner */}
      <Card style={styles.bannerCard}>
        <Logo
          size={40}
          withText
          textVariant="light"
          subtitle="Company Performance Report"
        />
        <Text style={styles.generatedText}>
          Generated {new Date().toLocaleDateString("en-US", { dateStyle: "long" })}
        </Text>
      </Card>

      {canExport ? (
        <View style={styles.exportRow}>
          <Button
            variant="primary"
            compact
            onPress={() =>
              exportDepartmentPerformancePdf(charts.departmentPerformance).catch((e) =>
                showToast(e.message, "error")
              )
            }
            icon={<FileText size={14} color={COLORS.white} />}
          >
            Export PDF
          </Button>
          <Button
            variant="secondary"
            compact
            onPress={() =>
              exportDepartmentPerformanceExcel(charts.departmentPerformance).catch((e) =>
                showToast(e.message, "error")
              )
            }
            icon={<Download size={14} color={COLORS.brand} />}
          >
            Export Excel (.xlsx)
          </Button>
        </View>
      ) : null}

      {/* Meeting Activity */}
      <Card>
        <CardHeader title="Meeting Activity" />
        <View style={styles.grid}>
          {[
            ["Total Meetings", cards.totalMeetings],
            ["Today's Meetings", cards.todaysMeetings],
            ["Upcoming Meetings", cards.upcomingMeetings],
            ["Completed Meetings", cards.completedMeetings],
          ].map(([label, val]) => (
            <View key={String(label)} style={styles.metricBox}>
              <Text style={styles.metricVal}>{val}</Text>
              <Text style={styles.metricLbl}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* Accountability */}
      <Card>
        <CardHeader title="Accountability Summary" />
        <View style={styles.grid}>
          {[
            ["Pending Actions", cards.pendingActionItems],
            ["Overdue Actions", cards.overdueActionItems],
            ["Completed Actions", cards.completedActionItems],
            ["Pending Decisions", cards.pendingDecisions],
          ].map(([label, val]) => (
            <View key={String(label)} style={styles.metricBox}>
              <Text style={styles.metricVal}>{val}</Text>
              <Text style={styles.metricLbl}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* Department Performance */}
      <Card>
        <CardHeader
          title="Department Performance"
          subtitle="Action item delivery rates across departments"
        />
        <View style={styles.deptList}>
          {charts.departmentPerformance.map((d) => (
            <View key={d.department} style={styles.deptItem}>
              <View style={styles.rowBetween}>
                <Text style={styles.deptName}>{d.department}</Text>
                <Text style={styles.deptRate}>{d.completionRate}%</Text>
              </View>
              <ProgressBar
                percent={d.completionRate}
                tone={d.overdue > 0 ? "warning" : "success"}
                height={8}
              />
              <Text style={styles.deptMeta}>
                {d.completed} completed / {d.total} total · {d.overdue} overdue
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </ScrollView>
  );
}

export default function ReportsScreen() {
  return (
    <PermissionGate permission="reports:view" resourceName="Reports & Analytics">
      <ReportsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 36 },
  bannerCard: {
    backgroundColor: COLORS.brandDark,
    borderColor: COLORS.brandDark,
    padding: SPACING.lg,
    gap: 10,
  },
  generatedText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: "rgba(255,255,255,0.75)",
  },
  exportRow: { flexDirection: "row", gap: SPACING.sm, flexWrap: "wrap" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  metricBox: {
    width: "48%",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    alignItems: "center",
    backgroundColor: COLORS.canvas,
  },
  metricVal: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.ink },
  metricLbl: { fontFamily: FONTS.regular, fontSize: 11.5, color: COLORS.inkMuted, textAlign: "center" },
  deptList: { padding: SPACING.lg, gap: SPACING.md },
  deptItem: { gap: 5 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  deptName: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.ink, flex: 1 },
  deptRate: { fontFamily: FONTS.monoBold, fontSize: 13, color: COLORS.brand },
  deptMeta: { fontFamily: FONTS.regular, fontSize: 11.5, color: COLORS.inkMuted },
});
