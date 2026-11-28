import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  Building2,
  Calendar,
  ExternalLink,
  Trash2,
} from "lucide-react-native";
import { actionItemsApi } from "../../../api/actionItems.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Avatar } from "../../../components/ui/Avatar";
import { PriorityBadge, StatusBadge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { CodeChip } from "../../../components/ui/CodeChip";
import { useAlert } from "../../../components/ui/ConfirmDialog";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import {
  getActionItemAssignees,
  type ActionItemStatus,
} from "../../../types";
import { formatFullDate, getRelativeDeadlineTag } from "../../../utils/formatters";
import { canEditActionItemRecord } from "../../../utils/permissions";

const STATUS_OPTIONS: ActionItemStatus[] = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];
const PROGRESS_STEPS = [0, 25, 50, 75, 100];

function ActionItemDetailContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const queryClient = useQueryClient();

  const [saving, setSaving] = useState(false);

  const {
    data: item,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["actionItem", id],
    queryFn: () => actionItemsApi.getById(id!),
    enabled: Boolean(id),
  });

  const [localProgress, setLocalProgress] = useState(0);

  useEffect(() => {
    if (item) {
      setLocalProgress(item.progressPercent);
    }
  }, [item]);

  if (isLoading && !item) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  if (error || !item) {
    return (
      <View style={styles.errorWrap}>
        <Card style={styles.errorCard}>
          <Text style={styles.errorTitle}>Action Item Not Found</Text>
          <Text style={styles.errorSub}>
            {(error as Error)?.message || "Could not load this action item."}
          </Text>
          <Button variant="primary" compact onPress={() => router.back()}>
            Go Back
          </Button>
        </Card>
      </View>
    );
  }

  const canEdit = canEditActionItemRecord(item, user, hasPermission);
  const canDelete =
    hasPermission("ADMIN_OVERRIDE") ||
    hasPermission("action_items:delete:all") ||
    hasPermission("action_items:delete:dept") ||
    hasPermission("action_items:delete:own");

  const assignees = getActionItemAssignees(item);
  const isCompleted = item.status === "COMPLETED";
  const urgency = getRelativeDeadlineTag(item.deadline, isCompleted);

  const updateItem = async (
    payload: Partial<{ status: ActionItemStatus; progressPercent: number }>
  ) => {
    setSaving(true);
    try {
      const updated = await actionItemsApi.update(item.id, payload);
      queryClient.setQueryData(["actionItem", id], updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["actionItems"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      showToast("Action item updated.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to update action item.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete Action Item",
      message: "Permanently remove this action item?",
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await actionItemsApi.remove(item.id);
      await queryClient.invalidateQueries({ queryKey: ["actionItems"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      showToast("Action item deleted.", "info");
      router.back();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete action item.", "error");
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: item.code,
          headerRight: () =>
            canDelete ? (
              <Pressable onPress={handleDelete} hitSlop={8}>
                <Trash2 size={18} color={COLORS.danger} />
              </Pressable>
            ) : null,
        }}
      />

      {/* Summary Card */}
      <Card style={styles.card}>
        <View style={styles.topMeta}>
          <CodeChip>{item.code}</CodeChip>
          <PriorityBadge priority={item.priority} />
          <StatusBadge status={item.status} />
        </View>
        <Text style={styles.title}>{item.title}</Text>
        {item.description ? (
          <Text style={styles.desc}>{item.description}</Text>
        ) : null}

        <View style={styles.infoBox}>
          <View style={styles.infoRow}>
            <Calendar size={15} color={COLORS.brand} />
            <Text style={styles.infoText}>
              Deadline: {formatFullDate(item.deadline)}
            </Text>
            {urgency ? (
              <Text
                style={[
                  styles.urgencyTag,
                  urgency.tone === "danger"
                    ? { color: COLORS.danger }
                    : urgency.tone === "warning"
                      ? { color: COLORS.warning }
                      : { color: COLORS.success },
                ]}
              >
                {urgency.text}
              </Text>
            ) : null}
          </View>
          <View style={styles.infoRow}>
            <Building2 size={15} color={COLORS.inkMuted} />
            <Text style={styles.infoText}>{item.department?.name}</Text>
          </View>
          {item.overdue && !isCompleted ? (
            <View style={styles.overdueBanner}>
              <AlertTriangle size={15} color={COLORS.danger} />
              <Text style={styles.overdueText}>
                This deliverable is past its deadline.
              </Text>
            </View>
          ) : null}
        </View>
      </Card>

      {/* Execution & Status Controls */}
      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Execution Progress</Text>
          <Text style={styles.pctValue}>{localProgress}%</Text>
        </View>
        <ProgressBar
          percent={localProgress}
          tone={item.overdue && !isCompleted ? "danger" : isCompleted ? "success" : "brand"}
          height={10}
        />

        {canEdit ? (
          <>
            <View style={styles.stepsRow}>
              {PROGRESS_STEPS.map((pct) => {
                const active = localProgress === pct;
                return (
                  <Pressable
                    key={pct}
                    disabled={saving}
                    onPress={() => {
                      setLocalProgress(pct);
                      updateItem({
                        progressPercent: pct,
                        status:
                          pct === 100
                            ? "COMPLETED"
                            : pct > 0 && item.status === "PENDING"
                              ? "IN_PROGRESS"
                              : undefined,
                      });
                    }}
                    style={[styles.stepBtn, active && styles.stepBtnActive]}
                  >
                    <Text
                      style={[
                        styles.stepText,
                        active && styles.stepTextActive,
                      ]}
                    >
                      {pct}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sectionSub}>Update Status</Text>
            <View style={styles.statusGrid}>
              {STATUS_OPTIONS.map((st) => {
                const active = item.status === st;
                return (
                  <Pressable
                    key={st}
                    disabled={saving}
                    onPress={() =>
                      updateItem({
                        status: st,
                        progressPercent: st === "COMPLETED" ? 100 : undefined,
                      })
                    }
                    style={[styles.statusBtn, active && styles.statusBtnActive]}
                  >
                    <Text
                      style={[
                        styles.statusBtnText,
                        active && styles.statusBtnTextActive,
                      ]}
                    >
                      {st.replace(/_/g, " ")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </Card>

      {/* Assignees */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>
          Responsible Assignees ({assignees.length})
        </Text>
        {assignees.map((u) => (
          <View key={u.id} style={styles.assigneeRow}>
            <Avatar name={u.name} color={u.avatarColor} url={u.avatarUrl} size="sm" />
            <View>
              <Text style={styles.assigneeName}>{u.name}</Text>
              <Text style={styles.assigneeSub}>{u.jobTitle || u.email || "Staff"}</Text>
            </View>
          </View>
        ))}
      </Card>

      {/* Source Meeting Link */}
      {item.meeting ? (
        <Pressable
          onPress={() => router.push(`/(app)/meetings/${item.meeting!.id}` as any)}
        >
          <Card style={styles.linkCard}>
            <View style={styles.linkMeta}>
              <Text style={styles.linkCaption}>Source Meeting</Text>
              <Text style={styles.linkTitle}>
                {item.meeting.code} · {item.meeting.title}
              </Text>
            </View>
            <ExternalLink size={16} color={COLORS.brand} />
          </Card>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

export default function ActionItemDetailScreen() {
  return (
    <PermissionGate permission="action_items:view" resourceName="Action Item Details">
      <ActionItemDetailContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  errorWrap: { flex: 1, justifyContent: "center", padding: SPACING.xl },
  errorCard: { padding: SPACING.xl, gap: SPACING.md, alignItems: "flex-start" },
  errorTitle: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.danger },
  errorSub: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkBody },
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 36 },
  card: { padding: SPACING.lg, gap: 10 },
  topMeta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  title: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.ink, lineHeight: 24 },
  desc: { fontFamily: FONTS.regular, fontSize: 13.5, color: COLORS.inkBody, lineHeight: 20 },
  infoBox: { gap: 8, paddingTop: 6 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  infoText: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkSecondary },
  urgencyTag: { fontFamily: FONTS.bold, fontSize: 12 },
  overdueBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  overdueText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.dangerText },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  sectionSub: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 4 },
  pctValue: { fontFamily: FONTS.monoBold, fontSize: 15, color: COLORS.brand },
  stepsRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  stepBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    backgroundColor: COLORS.surface,
  },
  stepBtnActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brand },
  stepText: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: COLORS.inkBody },
  stepTextActive: { color: COLORS.white },
  statusGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statusBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  statusBtnActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  statusBtnText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkBody },
  statusBtnTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
  assigneeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  assigneeName: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.ink },
  assigneeSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  linkCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  linkMeta: { flex: 1, gap: 2 },
  linkCaption: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.inkMuted },
  linkTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.brand },
});
