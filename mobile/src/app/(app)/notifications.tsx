import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  AlertOctagon,
  Bell,
  CalendarClock,
  CalendarDays,
  CalendarX,
  CheckCheck,
  FileCheck,
  Gavel,
  ListChecks,
  Trash2,
} from "lucide-react-native";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { useNotifications } from "../../context/NotificationContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { Notification } from "../../types";
import { formatRelativeTime } from "../../utils/formatters";
import { resolveNotificationLink } from "../../utils/permissions";

function getIconForType(type: string) {
  switch (type) {
    case "MEETING_CANCELLED":
      return { Icon: CalendarX, color: COLORS.danger };
    case "MEETING_POSTPONED":
      return { Icon: CalendarClock, color: COLORS.warning };
    case "MEETING_SIGN_REQUEST":
      return { Icon: FileCheck, color: COLORS.warning };
    case "ACTION_ASSIGNED":
    case "ACTION_ITEM_ASSIGNED":
    case "ACTION_DUE_SOON":
      return { Icon: ListChecks, color: COLORS.brand };
    case "ACTION_OVERDUE":
      return { Icon: AlertOctagon, color: COLORS.danger };
    case "DECISION_LOGGED":
      return { Icon: Gavel, color: COLORS.brand };
    default:
      return { Icon: CalendarDays, color: COLORS.brand };
  }
}

function NotificationsContent() {
  const {
    notifications,
    unreadCount,
    loading,
    markRead,
    markAllRead,
    clearRead,
    deleteNotification,
    refresh,
  } = useNotifications();
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");

  const readCount = useMemo(
    () => notifications.filter((n) => n.isRead).length,
    [notifications]
  );

  const displayed = useMemo(() => {
    if (filter === "UNREAD") return notifications.filter((n) => !n.isRead);
    return notifications;
  }, [notifications, filter]);

  const handleOpen = async (n: Notification) => {
    if (!n.isRead) {
      await markRead(n.id);
    }
    const target =
      resolveNotificationLink(n.link) ||
      (n.meetingId ? `/(app)/meetings/${n.meetingId}` : null);
    if (target) {
      router.push(target as any);
    }
  };

  return (
    <View style={styles.container}>
      {/* Action Bar */}
      <View style={styles.topBar}>
        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setFilter("ALL")}
            style={[styles.filterPill, filter === "ALL" && styles.filterPillActive]}
          >
            <Text
              style={[
                styles.filterText,
                filter === "ALL" && styles.filterTextActive,
              ]}
            >
              All ({notifications.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter("UNREAD")}
            style={[styles.filterPill, filter === "UNREAD" && styles.filterPillActive]}
          >
            <Text
              style={[
                styles.filterText,
                filter === "UNREAD" && styles.filterTextActive,
              ]}
            >
              Unread ({unreadCount})
            </Text>
          </Pressable>
        </View>

        <View style={styles.bulkRow}>
          {unreadCount > 0 ? (
            <Button
              variant="secondary"
              compact
              onPress={markAllRead}
              icon={<CheckCheck size={14} color={COLORS.brand} />}
            >
              Mark all read
            </Button>
          ) : null}
          {readCount > 0 ? (
            <Button
              variant="secondary"
              compact
              onPress={clearRead}
              icon={<Trash2 size={14} color={COLORS.danger} />}
            >
              {`Clear read (${readCount})`}
            </Button>
          ) : null}
        </View>
      </View>

      {loading && notifications.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.brand} />
        </View>
      ) : (
        <FlatList
          data={displayed}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={refresh}
              tintColor={COLORS.brand}
              colors={[COLORS.brand]}
            />
          }
          ListEmptyComponent={
            <Card>
              <EmptyState
                title={filter === "UNREAD" ? "No unread notifications" : "You're all caught up"}
                description="Meeting invites, signature requests, and assigned action alerts appear here."
                icon={<Bell size={28} color={COLORS.inkSubtle} />}
              />
            </Card>
          }
          renderItem={({ item }) => {
            const { Icon, color } = getIconForType(item.type);
            const isSignReq = item.type === "MEETING_SIGN_REQUEST";

            return (
              <Pressable onPress={() => handleOpen(item)}>
                <Card
                  style={[
                    styles.itemCard,
                    ...(!item.isRead
                      ? [isSignReq ? styles.unreadWarnCard : styles.unreadCard]
                      : []),
                  ]}
                >
                  <View style={[styles.iconBox, { backgroundColor: COLORS.surfaceSubtle }]}>
                    <Icon size={18} color={color} />
                  </View>
                  <View style={styles.itemBody}>
                    <View style={styles.itemTop}>
                      <Text style={styles.itemType}>
                        {item.type.replace(/_/g, " ")}
                      </Text>
                      <Text style={styles.itemTime}>
                        {formatRelativeTime(item.createdAt)}
                      </Text>
                    </View>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.itemMsg} numberOfLines={3}>
                      {item.message}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => deleteNotification(item.id)}
                    hitSlop={10}
                    style={styles.delBtn}
                  >
                    <Trash2 size={15} color={COLORS.inkSubtle} />
                  </Pressable>
                </Card>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

export default function NotificationsScreen() {
  return (
    <PermissionGate permission="notifications:view" resourceName="Notifications">
      <NotificationsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  filterRow: { flexDirection: "row", gap: 8 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  filterPillActive: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
  },
  filterText: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.inkBody },
  filterTextActive: { color: COLORS.white, fontFamily: FONTS.bold },
  bulkRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  listContent: { padding: SPACING.md, gap: SPACING.sm, paddingBottom: 32 },
  itemCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.md,
    padding: SPACING.md,
  },
  unreadCard: {
    borderColor: "rgba(11, 122, 107, 0.35)",
    backgroundColor: "#F5FBF9",
  },
  unreadWarnCard: {
    borderColor: COLORS.warningBorder,
    backgroundColor: COLORS.warningBg,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  itemBody: { flex: 1, minWidth: 0, gap: 3 },
  itemTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemType: { fontFamily: FONTS.bold, fontSize: 10, color: COLORS.brand },
  itemTime: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.inkSubtle },
  itemTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.ink },
  itemMsg: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkBody, lineHeight: 18 },
  delBtn: { padding: 4 },
});
