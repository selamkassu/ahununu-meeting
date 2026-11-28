import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import {
  BarChart3,
  Bell,
  Building2,
  ChevronRight,
  ClipboardList,
  Gavel,
  LogOut,
  NotebookText,
  Paperclip,
  Settings,
  ShieldCheck,
  User,
  UserCheck,
  Users,
} from "lucide-react-native";
import { Avatar } from "../../../components/ui/Avatar";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { useAlert } from "../../../components/ui/ConfirmDialog";
import { useAuth } from "../../../context/AuthContext";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";

interface MenuItem {
  label: string;
  subtitle: string;
  route: string;
  permission?: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  badge?: number;
}

export default function MoreHubScreen() {
  const { user, logout, hasPermission } = useAuth();
  const { unreadCount, pendingApprovalsCount } = useNotifications();
  const { confirm } = useAlert();

  const workspaceItems: MenuItem[] = [
    {
      label: "Agenda Overview",
      subtitle: "Upcoming discussion topics",
      route: "/(app)/agenda",
      permission: "agenda:view",
      icon: ClipboardList,
    },
    {
      label: "Meeting Minutes",
      subtitle: "Recorded proceedings & summaries",
      route: "/(app)/minutes",
      permission: "minutes:view",
      icon: NotebookText,
    },
    {
      label: "Decisions Registry",
      subtitle: "Track corporate resolutions",
      route: "/(app)/decisions",
      permission: "decisions:view",
      icon: Gavel,
    },
    {
      label: "Documents Archive",
      subtitle: "Files & attachments across meetings",
      route: "/(app)/documents",
      permission: "documents:view",
      icon: Paperclip,
    },
    {
      label: "Notifications",
      subtitle: "Invites, signature requests & alerts",
      route: "/(app)/notifications",
      permission: "notifications:view",
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    {
      label: "Reports & Analytics",
      subtitle: "Department performance & exports",
      route: "/(app)/reports",
      permission: "reports:view",
      icon: BarChart3,
    },
  ].filter((item) => !item.permission || hasPermission(item.permission));

  const adminItems: MenuItem[] = [
    {
      label: "User Approvals",
      subtitle: "Approve new sign-ups & assign roles",
      route: "/(app)/admin/user-approvals",
      permission: "users:approve",
      icon: UserCheck,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
    },
    {
      label: "Users",
      subtitle: "Directory & account status control",
      route: "/(app)/admin/users",
      permission: "users:view",
      icon: Users,
    },
    {
      label: "Roles & Permissions",
      subtitle: "Dynamic access matrices",
      route: "/(app)/admin/roles",
      permission: "roles:view",
      icon: ShieldCheck,
    },
    {
      label: "Departments",
      subtitle: "Organizational units & department heads",
      route: "/(app)/admin/departments",
      permission: "departments:view",
      icon: Building2,
    },
    {
      label: "Settings",
      subtitle: "Email delivery & server diagnostics",
      route: "/(app)/settings",
      permission: "settings:view",
      icon: Settings,
    },
  ].filter((item) => !item.permission || hasPermission(item.permission));

  const handleSignOut = async () => {
    const ok = await confirm({
      title: "Sign Out",
      message: "Are you sure you want to sign out of Ahununu Meeting Portal?",
      confirmLabel: "Sign Out",
      tone: "danger",
    });
    if (!ok) return;
    await logout();
    router.replace("/(auth)/login");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* User Identity Card */}
      <Pressable onPress={() => router.push("/(app)/profile")}>
        <Card style={styles.profileCard}>
          <Avatar
            name={user?.name || "U"}
            color={user?.avatarColor}
            url={user?.avatarUrl}
            size="lg"
          />
          <View style={styles.profileMeta}>
            <Text style={styles.profileName}>{user?.name}</Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {user?.email}
            </Text>
            <View style={styles.roleRow}>
              <Badge tone="brand">{user?.role?.name || "Member"}</Badge>
            </View>
          </View>
          <ChevronRight size={18} color={COLORS.inkSubtle} />
        </Card>
      </Pressable>

      {/* Workspace Modules */}
      {workspaceItems.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Portal Modules</Text>
          <Card>
            {workspaceItems.map((item, idx) => (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route as any)}
                style={[
                  styles.menuRow,
                  idx < workspaceItems.length - 1 && styles.menuBorder,
                ]}
              >
                <View style={styles.menuIcon}>
                  <item.icon size={18} color={COLORS.brand} />
                </View>
                <View style={styles.menuText}>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  <Text style={styles.menuSub}>{item.subtitle}</Text>
                </View>
                {item.badge ? (
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>{item.badge}</Text>
                  </View>
                ) : null}
                <ChevronRight size={16} color={COLORS.inkSubtle} />
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}

      {/* Administration */}
      {adminItems.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Administration</Text>
          <Card>
            {adminItems.map((item, idx) => (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route as any)}
                style={[
                  styles.menuRow,
                  idx < adminItems.length - 1 && styles.menuBorder,
                ]}
              >
                <View style={styles.menuIcon}>
                  <item.icon size={18} color={COLORS.brand} />
                </View>
                <View style={styles.menuText}>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  <Text style={styles.menuSub}>{item.subtitle}</Text>
                </View>
                {item.badge ? (
                  <View style={[styles.countBadge, { backgroundColor: COLORS.warning }]}>
                    <Text style={styles.countBadgeText}>{item.badge}</Text>
                  </View>
                ) : null}
                <ChevronRight size={16} color={COLORS.inkSubtle} />
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}

      {/* Account Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Card>
          <Pressable
            onPress={() => router.push("/(app)/profile")}
            style={[styles.menuRow, styles.menuBorder]}
          >
            <View style={styles.menuIcon}>
              <User size={18} color={COLORS.inkSecondary} />
            </View>
            <View style={styles.menuText}>
              <Text style={styles.menuLabel}>My Profile</Text>
              <Text style={styles.menuSub}>Personal details, password & biometrics</Text>
            </View>
            <ChevronRight size={16} color={COLORS.inkSubtle} />
          </Pressable>
          <Pressable onPress={handleSignOut} style={styles.menuRow}>
            <View style={[styles.menuIcon, { backgroundColor: COLORS.dangerBg }]}>
              <LogOut size={18} color={COLORS.danger} />
            </View>
            <View style={styles.menuText}>
              <Text style={[styles.menuLabel, { color: COLORS.danger }]}>Sign Out</Text>
              <Text style={styles.menuSub}>Clear local session token</Text>
            </View>
          </Pressable>
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.lg, paddingBottom: 36 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  profileMeta: { flex: 1, minWidth: 0, gap: 2 },
  profileName: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.ink },
  profileEmail: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkMuted },
  roleRow: { marginTop: 4 },
  section: { gap: 8 },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.inkSecondary,
    paddingHorizontal: 4,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
  },
  menuBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSubtle,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    backgroundColor: COLORS.brandSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  menuText: { flex: 1, minWidth: 0 },
  menuLabel: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.ink },
  menuSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 1 },
  countBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.danger,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  countBadgeText: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.white },
});
