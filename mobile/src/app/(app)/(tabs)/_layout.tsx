import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tabs, router } from "expo-router";
import {
  Bell,
  Calendar,
  LayoutGrid,
  ListChecks,
  Menu,
  Users,
} from "lucide-react-native";
import { Avatar } from "../../../components/ui/Avatar";
import { useAuth } from "../../../context/AuthContext";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS } from "../../../theme/tokens";

const TAB_PALETTE = {
  surface: "#FFFFFF",
  canvasChip: "#F6F4EE",
  border: "#E5E2D9",
  headerBorder: "#EEECE4",
  brand: "#0B7A6B",
  ink: "#131D1B",
  muted: "#66706D",
  badgeRed: "#B3392F",
  avatarPurple: "#6D4C9F",
} as const;

export function HeaderRightActions() {
  const { user, hasPermission } = useAuth();
  const { unreadCount } = useNotifications();
  const displayCount = unreadCount > 99 ? "99+" : String(unreadCount);
  const avatarInitial = (user?.name?.trim()[0] || "U").toUpperCase();
  const useSoftPurple =
    !user?.avatarColor ||
    ["#7C3AED", "#6B4E9B", "#6B21A8"].includes(user.avatarColor.toUpperCase());
  const avatarBg = useSoftPurple ? TAB_PALETTE.avatarPurple : user.avatarColor;

  return (
    <View style={styles.headerRight}>
      {hasPermission("notifications:view") ? (
        <Pressable
          onPress={() => router.push("/(app)/notifications")}
          hitSlop={8}
          style={styles.bellBtn}
          accessibilityLabel="Notifications"
        >
          <Bell size={18} color={TAB_PALETTE.ink} />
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
        {user?.avatarUrl ? (
          <Avatar
            name={user?.name || "U"}
            color={avatarBg}
            url={user.avatarUrl}
            size="md"
          />
        ) : (
          <View
            style={[
              styles.headerAvatar,
              { backgroundColor: avatarBg || TAB_PALETTE.avatarPurple },
            ]}
          >
            <Text style={styles.headerAvatarInitial}>{avatarInitial}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { hasPermission } = useAuth();
  const { pendingApprovalsCount } = useNotifications();

  const canDashboard = hasPermission("dashboard:view");
  const canMeetings = hasPermission("meetings:view");
  const canActionItems = hasPermission("action_items:view");
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: TAB_PALETTE.brand,
        tabBarInactiveTintColor: TAB_PALETTE.muted,
        tabBarStyle: {
          backgroundColor: TAB_PALETTE.surface,
          borderTopColor: TAB_PALETTE.border,
          borderTopWidth: 1,
          height: 56 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: {
          fontFamily: FONTS.medium,
          fontSize: 11,
        },
        headerTitleAlign: "left",
        headerStyle: {
          backgroundColor: TAB_PALETTE.surface,
          borderBottomWidth: 1,
          borderBottomColor: TAB_PALETTE.headerBorder,
          height: 62 + insets.top,
        },
        headerRightContainerStyle: {
          overflow: "visible",
          paddingTop: 4,
          paddingBottom: 2,
          paddingRight: 0,
          alignItems: "center",
          justifyContent: "flex-end",
        },
        headerTitleStyle: {
          fontFamily: FONTS.bold,
          fontSize: 22,
          letterSpacing: -0.3,
          color: TAB_PALETTE.ink,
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
          tabBarIcon: ({ color }) => <LayoutGrid size={21} color={color} />,
        }}
      />
      <Tabs.Screen
        name="meetings"
        options={{
          title: "Meetings",
          href: canMeetings ? undefined : null,
          tabBarIcon: ({ color }) => <Users size={21} color={color} />,
        }}
      />
      <Tabs.Screen
        name="action-items"
        options={{
          title: "Actions",
          href: canActionItems ? undefined : null,
          tabBarIcon: ({ color }) => <ListChecks size={21} color={color} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          href: canMeetings ? undefined : null,
          tabBarIcon: ({ color }) => <Calendar size={21} color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarBadge:
            pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: TAB_PALETTE.badgeRed,
            color: COLORS.white,
            fontSize: 10,
          },
          tabBarIcon: ({ color }) => <Menu size={21} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginRight: 16,
    paddingRight: 0,
    paddingTop: 4,
    paddingBottom: 2,
    overflow: "visible",
  },
  bellBtn: {
    position: "relative",
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TAB_PALETTE.canvasChip,
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: TAB_PALETTE.badgeRed,
    borderWidth: 1.5,
    borderColor: TAB_PALETTE.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    zIndex: 2,
  },
  badgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9.5,
    color: COLORS.white,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatarInitial: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.white,
  },
});
