import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Tabs, router } from "expo-router";
import {
  Bell,
  Calendar,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  Menu,
} from "lucide-react-native";
import { Avatar } from "../../../components/ui/Avatar";
import { useAuth } from "../../../context/AuthContext";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS } from "../../../theme/tokens";

function HeaderRightActions() {
  const { user, hasPermission } = useAuth();
  const { unreadCount } = useNotifications();
  const displayCount = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <View style={styles.headerRight}>
      {hasPermission("notifications:view") ? (
        <Pressable
          onPress={() => router.push("/(app)/notifications")}
          hitSlop={8}
          style={styles.bellBtn}
          accessibilityLabel="Notifications"
        >
          <Bell size={20} color={COLORS.inkSecondary} />
          {unreadCount > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{displayCount}</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => router.push("/(app)/profile")}
        hitSlop={8}
        accessibilityLabel="My Profile"
      >
        <Avatar
          name={user?.name || "U"}
          color={user?.avatarColor}
          url={user?.avatarUrl}
          size="sm"
        />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const { hasPermission } = useAuth();
  const { pendingApprovalsCount } = useNotifications();

  const canDashboard = hasPermission("dashboard:view");
  const canMeetings = hasPermission("meetings:view");
  const canActionItems = hasPermission("action_items:view");

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.brand,
        tabBarInactiveTintColor: COLORS.inkMuted,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontFamily: FONTS.medium,
          fontSize: 11,
        },
        headerStyle: {
          backgroundColor: COLORS.surface,
        },
        headerTitleStyle: {
          fontFamily: FONTS.bold,
          fontSize: 17,
          color: COLORS.ink,
        },
        headerShadowVisible: false,
        headerRight: () => <HeaderRightActions />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          href: canDashboard ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="meetings"
        options={{
          title: "Meetings",
          href: canMeetings ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <CalendarDays size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="action-items"
        options={{
          title: "Actions",
          href: canActionItems ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <ListChecks size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          href: canMeetings ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Calendar size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarBadge:
            pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: COLORS.warning,
            color: COLORS.white,
            fontSize: 10,
          },
          tabBarIcon: ({ color, size }) => <Menu size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginRight: 16,
  },
  bellBtn: {
    position: "relative",
    padding: 4,
  },
  badge: {
    position: "absolute",
    top: -2,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: COLORS.danger,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9.5,
    color: COLORS.white,
  },
});
