import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { BarChart, PieChart } from "react-native-gifted-charts";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { DashboardResponse } from "../../types";
import { Card, CardHeader } from "../ui/Card";

const STATUS_COLORS: Record<string, string> = {
  PENDING: "#E0932B",
  IN_PROGRESS: "#AED580",
  POSTPONED: "#D97706",
  COMPLETED: "#0B7A6B",
  CANCELLED: "#D64545",
};

export function DashboardCharts({ charts }: { charts: DashboardResponse["charts"] }) {
  const barData = (charts.monthlyMeetings || []).map((m) => ({
    value: m.count,
    label: m.month,
    frontColor: COLORS.brand,
  }));

  const lineData = (charts.monthlyMeetings || []).map((m) => ({
    value: m.completed,
    // Render SVG circles via renderSpecificDataPoints (no onPress -> avoids react-native-svg injecting onResponderTerminate onto DOM <circle> in React 19 Web)
    showDataPoint: true,
    dataPointColor: COLORS.accentDark,
    dataPointRadius: 3.5,
  })) as Array<{
    value: number;
    showDataPoint?: boolean;
    dataPointColor?: string;
    dataPointRadius?: number;
  }>;

  const pieData = (charts.actionItemStatus || [])
    .filter((s) => s.count > 0)
    .map((s) => ({
      value: s.count,
      color: STATUS_COLORS[s.status] || COLORS.inkSubtle,
      text: String(s.count),
    }));

  const totalActionCount = (charts.actionItemStatus || []).reduce(
    (sum, s) => sum + s.count,
    0
  );

  const completionRate = Math.min(100, Math.max(0, charts.meetingCompletionRate || 0));

  return (
    <View style={styles.stack}>
      {/* 1. Monthly Meetings (Bar + Line) */}
      <Card>
        <CardHeader
          title="Monthly Meetings"
          subtitle="Trailing 6 months, scheduled vs completed"
        />
        <View style={styles.chartBody}>
          {barData.length > 0 ? (
            <>
              <BarChart
                data={barData}
                showLine
                lineData={lineData}
                lineConfig={{
                  color: COLORS.accent,
                  thickness: 2.5,
                  curved: true,
                  hideDataPoints: true,
                  dataPointsColor: COLORS.accentDark,
                  dataPointsRadius: 3.5,
                }}
                barWidth={22}
                spacing={22}
                initialSpacing={14}
                roundedTop
                noOfSections={4}
                yAxisThickness={0}
                xAxisColor={COLORS.border}
                rulesColor={COLORS.surfaceSubtle}
                rulesType="dashed"
                yAxisTextStyle={styles.axisText}
                xAxisLabelTextStyle={styles.axisText}
                height={170}
                isAnimated
              />
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: COLORS.brand }]} />
                  <Text style={styles.legendLabel}>Meetings</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: COLORS.accentDark }]} />
                  <Text style={styles.legendLabel}>Completed</Text>
                </View>
              </View>
            </>
          ) : (
            <Text style={styles.emptyText}>No monthly meeting records yet.</Text>
          )}
        </View>
      </Card>

      {/* 2. Action Item Status Donut */}
      <Card>
        <CardHeader
          title="Action Item Status"
          subtitle="Distribution across all action items"
        />
        <View style={styles.donutWrap}>
          {pieData.length > 0 ? (
            <>
              <PieChart
                data={pieData}
                donut
                radius={76}
                innerRadius={50}
                innerCircleColor={COLORS.surface}
                centerLabelComponent={() => (
                  <View style={styles.centerLabel}>
                    <Text style={styles.centerNum}>{totalActionCount}</Text>
                    <Text style={styles.centerSub}>Total</Text>
                  </View>
                )}
              />
              <View style={styles.donutLegend}>
                {(charts.actionItemStatus || []).map((entry) => (
                  <View key={entry.status} style={styles.donutLegendRow}>
                    <View
                      style={[
                        styles.legendDot,
                        { backgroundColor: STATUS_COLORS[entry.status] || COLORS.inkSubtle },
                      ]}
                    />
                    <Text style={styles.donutLegendText} numberOfLines={1}>
                      {entry.status.replace(/_/g, " ")}
                    </Text>
                    <Text style={styles.donutLegendCount}>{entry.count}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Text style={styles.emptyText}>No action items recorded yet.</Text>
          )}
        </View>
      </Card>

      {/* 3. Department Performance Horizontal Bars */}
      <Card>
        <CardHeader
          title="Department Performance"
          subtitle="Action item completion rate by department"
        />
        <View style={styles.deptList}>
          {(charts.departmentPerformance || []).length === 0 ? (
            <Text style={styles.emptyText}>No department data available.</Text>
          ) : (
            charts.departmentPerformance.map((dept) => {
              const rate = Math.min(100, Math.max(0, dept.completionRate || 0));
              return (
                <View key={dept.department} style={styles.deptItem}>
                  <View style={styles.deptTop}>
                    <Text style={styles.deptName} numberOfLines={1}>
                      {dept.department}
                    </Text>
                    <Text style={styles.deptRate}>{rate}%</Text>
                  </View>
                  <View style={styles.deptTrack}>
                    <View
                      style={[
                        styles.deptFill,
                        {
                          width: `${rate}%`,
                          backgroundColor: COLORS.success,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.deptSub}>
                    {dept.completed}/{dept.total} completed
                    {dept.overdue > 0 ? ` · ${dept.overdue} overdue` : ""}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      </Card>

      {/* 4. Meeting Completion Rate Radial Gauge */}
      <Card>
        <CardHeader title="Meeting Completion Rate" subtitle="Overall, all-time" />
        <View style={styles.gaugeWrap}>
          <PieChart
            data={[
              { value: Math.max(completionRate, 0.01), color: COLORS.brand },
              {
                value: Math.max(100 - completionRate, 0.01),
                color: COLORS.surfaceSubtle,
              },
            ]}
            donut
            radius={68}
            innerRadius={50}
            innerCircleColor={COLORS.surface}
            centerLabelComponent={() => (
              <View style={styles.centerLabel}>
                <Text style={styles.gaugePercent}>{completionRate}%</Text>
                <Text style={styles.centerSub}>completed</Text>
              </View>
            )}
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  chartBody: {
    padding: SPACING.lg,
    gap: SPACING.md,
    alignItems: "center",
  },
  axisText: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: COLORS.inkMuted,
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: SPACING.lg,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkBody,
  },
  donutWrap: {
    padding: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    gap: SPACING.lg,
    flexWrap: "wrap",
  },
  centerLabel: {
    alignItems: "center",
    justifyContent: "center",
  },
  centerNum: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: COLORS.ink,
  },
  centerSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  donutLegend: {
    flex: 1,
    minWidth: 140,
    gap: 8,
  },
  donutLegendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  donutLegendText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkBody,
  },
  donutLegendCount: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    color: COLORS.ink,
  },
  deptList: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  deptItem: {
    gap: 5,
  },
  deptTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  deptName: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.inkSecondary,
  },
  deptRate: {
    fontFamily: FONTS.monoBold,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  deptTrack: {
    height: 9,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceSubtle,
    overflow: "hidden",
  },
  deptFill: {
    height: "100%",
    borderRadius: RADII.full,
  },
  deptSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  gaugeWrap: {
    padding: SPACING.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  gaugePercent: {
    fontFamily: FONTS.bold,
    fontSize: 24,
    color: COLORS.ink,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: "center",
    paddingVertical: 20,
  },
});
