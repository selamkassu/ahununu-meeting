import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { BarChart, PieChart } from "react-native-gifted-charts";
import { COLORS, FONTS, RADII } from "../../theme/tokens";
import type { DashboardResponse } from "../../types";

const CHART_PALETTE = {
  surface: "#FFFFFF",
  border: "#E5E2D9",
  rule: "#EEECE4",
  track: "#EFECE4",
  ink: "#131D1B",
  inkBody: "#3A4744",
  muted: "#6E7774",
  teal: "#0B7A6B",
  amber: "#F2B04A",
  lime: "#AED580",
  crimson: "#B3392F",
} as const;

const STATUS_COLORS: Record<string, string> = {
  PENDING: CHART_PALETTE.amber,
  IN_PROGRESS: CHART_PALETTE.lime,
  POSTPONED: "#D97706",
  COMPLETED: CHART_PALETTE.teal,
  CANCELLED: CHART_PALETTE.crimson,
};

function DashboardChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardSubtitle}>{subtitle}</Text>
      </View>
      {children}
    </View>
  );
}

export function DashboardCharts({ charts }: { charts: DashboardResponse["charts"] }) {
  const { width: windowWidth } = useWindowDimensions();
  const monthly = charts.monthlyMeetings || [];

  const barWidth = 11;
  const innerGap = 3;
  const monthCount = Math.max(monthly.length, 1);
  const plotWidth = Math.min(420, Math.max(210, windowWidth - 104));
  const groupGap = Math.max(
    8,
    Math.min(
      18,
      Math.floor((plotWidth - 22 - monthCount * (barWidth * 2 + innerGap)) / monthCount)
    )
  );

  const groupedBarData = monthly.flatMap((m) => [
    {
      value: m.count,
      label: m.month,
      spacing: innerGap,
      labelWidth: barWidth * 2 + innerGap + 4,
      labelTextStyle: styles.axisText,
      frontColor: CHART_PALETTE.teal,
      barBorderTopLeftRadius: 5,
      barBorderTopRightRadius: 5,
      barBorderBottomLeftRadius: 2,
      barBorderBottomRightRadius: 2,
    },
    {
      value: m.completed,
      spacing: groupGap,
      frontColor: CHART_PALETTE.amber,
      barBorderTopLeftRadius: 5,
      barBorderTopRightRadius: 5,
      barBorderBottomLeftRadius: 2,
      barBorderBottomRightRadius: 2,
    },
  ]);

  const rawMax = Math.max(...monthly.flatMap((m) => [m.count, m.completed]), 1);
  const maxValue = rawMax <= 10 ? 10 : Math.ceil(rawMax / 2) * 2;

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
      {/* 1. Monthly Meetings (Grouped Paired Pill Bars: Scheduled vs Completed) */}
      <DashboardChartCard
        title="Monthly Meetings"
        subtitle="Trailing 6 months, scheduled vs completed"
      >
        <View style={styles.chartBody}>
          {groupedBarData.length > 0 ? (
            <>
              <View style={styles.barWrap}>
                <BarChart
                  data={groupedBarData}
                  width={plotWidth}
                  yAxisLabelWidth={26}
                  barWidth={barWidth}
                  initialSpacing={10}
                  endSpacing={6}
                  noOfSections={2}
                  maxValue={maxValue}
                  yAxisThickness={0}
                  xAxisThickness={1}
                  xAxisColor={CHART_PALETTE.rule}
                  rulesColor={CHART_PALETTE.rule}
                  rulesType="solid"
                  yAxisTextStyle={styles.axisText}
                  xAxisLabelTextStyle={styles.axisText}
                  height={156}
                />
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View
                    style={[styles.legendSquare, { backgroundColor: CHART_PALETTE.teal }]}
                  />
                  <Text style={styles.legendLabel}>Scheduled</Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[styles.legendSquare, { backgroundColor: CHART_PALETTE.amber }]}
                  />
                  <Text style={styles.legendLabel}>Completed</Text>
                </View>
              </View>
            </>
          ) : (
            <Text style={styles.emptyText}>No monthly meeting records yet.</Text>
          )}
        </View>
      </DashboardChartCard>

      {/* 2. Action Item Status Donut */}
      <DashboardChartCard
        title="Action Item Status"
        subtitle="Distribution across all action items"
      >
        <View style={styles.donutWrap}>
          {pieData.length > 0 ? (
            <>
              <PieChart
                data={pieData}
                donut
                radius={76}
                innerRadius={50}
                innerCircleColor={CHART_PALETTE.surface}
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
      </DashboardChartCard>

      {/* 3. Department Performance Horizontal Bars */}
      <DashboardChartCard
        title="Department Performance"
        subtitle="Action item completion rate by department"
      >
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
                          backgroundColor: CHART_PALETTE.teal,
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
      </DashboardChartCard>

      {/* 4. Meeting Completion Rate Radial Gauge */}
      <DashboardChartCard
        title="Meeting Completion Rate"
        subtitle="Overall, all-time"
      >
        <View style={styles.gaugeWrap}>
          <PieChart
            data={[
              { value: Math.max(completionRate, 0.01), color: CHART_PALETTE.teal },
              {
                value: Math.max(100 - completionRate, 0.01),
                color: CHART_PALETTE.track,
              },
            ]}
            donut
            radius={68}
            innerRadius={50}
            innerCircleColor={CHART_PALETTE.surface}
            centerLabelComponent={() => (
              <View style={styles.centerLabel}>
                <Text style={styles.gaugePercent}>{completionRate}%</Text>
                <Text style={styles.centerSub}>completed</Text>
              </View>
            )}
          />
        </View>
      </DashboardChartCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  card: {
    backgroundColor: CHART_PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CHART_PALETTE.border,
    overflow: "hidden",
    shadowColor: COLORS.black,
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  cardHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
    gap: 2,
  },
  cardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    lineHeight: 22,
    color: CHART_PALETTE.ink,
  },
  cardSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 17,
    color: CHART_PALETTE.muted,
  },
  chartBody: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 14,
  },
  barWrap: {
    alignItems: "center",
  },
  axisText: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: CHART_PALETTE.muted,
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    gap: 18,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendSquare: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: CHART_PALETTE.inkBody,
  },
  donutWrap: {
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    gap: 16,
    flexWrap: "wrap",
  },
  centerLabel: {
    alignItems: "center",
    justifyContent: "center",
  },
  centerNum: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: CHART_PALETTE.ink,
  },
  centerSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: CHART_PALETTE.muted,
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
    color: CHART_PALETTE.inkBody,
  },
  donutLegendCount: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    color: CHART_PALETTE.ink,
  },
  deptList: {
    padding: 16,
    gap: 12,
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
    color: CHART_PALETTE.ink,
  },
  deptRate: {
    fontFamily: FONTS.monoBold,
    fontSize: 12.5,
    color: CHART_PALETTE.ink,
  },
  deptTrack: {
    height: 9,
    borderRadius: RADII.full,
    backgroundColor: CHART_PALETTE.track,
    overflow: "hidden",
  },
  deptFill: {
    height: "100%",
    borderRadius: RADII.full,
  },
  deptSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: CHART_PALETTE.muted,
  },
  gaugeWrap: {
    padding: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  gaugePercent: {
    fontFamily: FONTS.bold,
    fontSize: 24,
    color: CHART_PALETTE.ink,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: CHART_PALETTE.muted,
    textAlign: "center",
    paddingVertical: 20,
  },
});
