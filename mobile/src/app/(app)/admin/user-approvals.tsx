import React, { useState } from "react";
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
import { Check, Trash2, UserCheck, XCircle } from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { notificationsApi } from "../../../api/notifications.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Avatar } from "../../../components/ui/Avatar";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { useToast } from "../../../components/ui/Toast";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import type { User } from "../../../types";
import { formatRelativeTime } from "../../../utils/formatters";

function UserApprovalsContent() {
  const { showToast } = useToast();
  const { refreshPendingApprovals, refresh: refreshNotifs } = useNotifications();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"pending" | "audit">("pending");
  const [assignments, setAssignments] = useState<
    Record<string, { roleId: string; departmentId: string }>
  >({});
  const [rejectUser, setRejectUser] = useState<User | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    data: pendingUsers = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["users", "approvals"],
    queryFn: adminApi.getPendingApprovals,
  });

  const { data: roles = [] } = useQuery({
    queryKey: ["roles"],
    queryFn: () => adminApi.listRoles(false),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: adminApi.listDepartments,
  });

  const { data: auditLogs = [], refetch: refetchAudit } = useQuery({
    queryKey: ["notifications", "admin"],
    queryFn: notificationsApi.getAdminNotifications,
  });

  const getSelection = (u: User) =>
    assignments[u.id] || {
      roleId: roles.find((r) => r.code === "PARTICIPANT")?.id || roles[0]?.id || "",
      departmentId: u.departmentId || u.department?.id || "",
    };

  const setField = (
    userId: string,
    patch: Partial<{ roleId: string; departmentId: string }>
  ) => {
    setAssignments((prev) => {
      const userObj = pendingUsers.find((u) => u.id === userId);
      const base = prev[userId] || {
        roleId: roles.find((r) => r.code === "PARTICIPANT")?.id || roles[0]?.id || "",
        departmentId: userObj?.departmentId || userObj?.department?.id || "",
      };
      return { ...prev, [userId]: { ...base, ...patch } };
    });
  };

  const handleApprove = async (u: User) => {
    const sel = getSelection(u);
    if (!sel.roleId) {
      showToast("Please select a role to assign.", "error");
      return;
    }
    setBusyId(u.id);
    try {
      await adminApi.approveUser(u.id, {
        roleId: sel.roleId,
        departmentId: sel.departmentId || null,
      });
      await Promise.all([
        refetch(),
        refetchAudit(),
        refreshPendingApprovals(),
        refreshNotifs(),
        queryClient.invalidateQueries({ queryKey: ["users"] }),
      ]);
      showToast(`Approved ${u.name}.`, "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to approve user.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectUser) return;
    setBusyId(rejectUser.id);
    try {
      await adminApi.rejectUser(rejectUser.id, rejectReason.trim() || undefined);
      setRejectUser(null);
      setRejectReason("");
      await Promise.all([
        refetch(),
        refetchAudit(),
        refreshPendingApprovals(),
        refreshNotifs(),
      ]);
      showToast("Registration declined.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to decline user.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleClearProcessed = async () => {
    try {
      await notificationsApi.clearProcessedAdminNotifications();
      await refetchAudit();
      showToast("Cleared processed audit records.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to clear records.", "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setTab("pending")}
          style={[styles.tabPill, tab === "pending" && styles.tabPillActive]}
        >
          <Text
            style={[styles.tabText, tab === "pending" && styles.tabTextActive]}
          >
            Pending ({pendingUsers.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("audit")}
          style={[styles.tabPill, tab === "audit" && styles.tabPillActive]}
        >
          <Text
            style={[styles.tabText, tab === "audit" && styles.tabTextActive]}
          >
            Audit Trail ({auditLogs.length})
          </Text>
        </Pressable>
      </View>

      {tab === "pending" ? (
        isLoading && pendingUsers.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.brand} />
          </View>
        ) : (
          <FlatList
            data={pendingUsers}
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
                  title="No pending registrations"
                  description="New user registrations awaiting role assignment appear here."
                  icon={<UserCheck size={28} color={COLORS.inkSubtle} />}
                />
              </Card>
            }
            renderItem={({ item }) => {
              const sel = getSelection(item);
              const busy = busyId === item.id;
              return (
                <Card style={styles.card}>
                  <View style={styles.userRow}>
                    <Avatar name={item.name} color={item.avatarColor} size="md" />
                    <View style={styles.userMeta}>
                      <Text style={styles.userName}>{item.name}</Text>
                      <Text style={styles.userEmail}>{item.email}</Text>
                      {item.jobTitle ? (
                        <Text style={styles.jobTitle}>{item.jobTitle}</Text>
                      ) : null}
                    </View>
                    <Badge tone="warning">Pending</Badge>
                  </View>

                  <Text style={styles.subLabel}>Assign Role *</Text>
                  <View style={styles.chipWrap}>
                    {roles.map((r) => (
                      <Pressable
                        key={r.id}
                        onPress={() => setField(item.id, { roleId: r.id })}
                        style={[
                          styles.choiceChip,
                          sel.roleId === r.id && styles.choiceChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            sel.roleId === r.id && styles.choiceTextActive,
                          ]}
                        >
                          {r.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.subLabel}>Department</Text>
                  <View style={styles.chipWrap}>
                    {departments.map((d) => (
                      <Pressable
                        key={d.id}
                        onPress={() => setField(item.id, { departmentId: d.id })}
                        style={[
                          styles.choiceChip,
                          sel.departmentId === d.id && styles.choiceChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            sel.departmentId === d.id && styles.choiceTextActive,
                          ]}
                        >
                          {d.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.btnRow}>
                    <Button
                      variant="secondary"
                      compact
                      disabled={busy}
                      onPress={() => setRejectUser(item)}
                      icon={<XCircle size={14} color={COLORS.danger} />}
                    >
                      Decline
                    </Button>
                    <Button
                      variant="primary"
                      compact
                      loading={busy}
                      onPress={() => handleApprove(item)}
                      icon={<Check size={14} color={COLORS.white} />}
                    >
                      Approve & Activate
                    </Button>
                  </View>
                </Card>
              );
            }}
          />
        )
      ) : (
        <FlatList
          data={auditLogs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            auditLogs.some((a) => a.isRead) ? (
              <View style={styles.auditHeader}>
                <Button
                  variant="secondary"
                  compact
                  onPress={handleClearProcessed}
                  icon={<Trash2 size={14} color={COLORS.danger} />}
                >
                  Clear Processed
                </Button>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <Card>
              <EmptyState
                title="Audit log empty"
                description="Registration approval events are logged here."
              />
            </Card>
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <View style={styles.rowBetween}>
                <Badge tone={item.isRead ? "neutral" : "warning"}>
                  {item.isRead ? "Processed" : "Pending"}
                </Badge>
                <Text style={styles.time}>{formatRelativeTime(item.createdAt)}</Text>
              </View>
              <Text style={styles.userName}>{item.title}</Text>
              <Text style={styles.userEmail}>{item.message}</Text>
            </Card>
          )}
        />
      )}

      <ModalSheet
        open={Boolean(rejectUser)}
        onClose={() => setRejectUser(null)}
        title={`Decline ${rejectUser?.name || "Registration"}`}
        footer={
          <Button
            variant="danger"
            loading={Boolean(rejectUser && busyId === rejectUser.id)}
            onPress={handleReject}
          >
            Confirm Decline
          </Button>
        }
      >
        <Field label="Reason (Optional)">
          <Input
            value={rejectReason}
            onChangeText={setRejectReason}
            placeholder="Reason communicated to applicant..."
            multiline
          />
        </Field>
      </ModalSheet>
    </View>
  );
}

export default function UserApprovalsScreen() {
  return (
    <PermissionGate permission="users:approve" resourceName="User Approvals">
      <UserApprovalsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  tabBar: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    padding: SPACING.md,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  tabPillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  tabText: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.inkBody },
  tabTextActive: { fontFamily: FONTS.bold, color: COLORS.white },
  listContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  card: { padding: SPACING.lg, gap: 10 },
  userRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  userMeta: { flex: 1, minWidth: 0, gap: 2 },
  userName: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  userEmail: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkMuted },
  jobTitle: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkSecondary },
  subLabel: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.inkSecondary },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  choiceChipActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  choiceText: { fontFamily: FONTS.medium, fontSize: 11.5, color: COLORS.inkBody },
  choiceTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
  btnRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  auditHeader: { alignItems: "flex-end", marginBottom: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  time: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.inkSubtle },
});
