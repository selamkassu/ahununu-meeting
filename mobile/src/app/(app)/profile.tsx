import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  Fingerprint,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Menu,
  Palette,
  Shield,
  Sparkles,
  User as UserIcon,
} from "lucide-react-native";
import { authApi } from "../../api/auth.api";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { useAlert } from "../../components/ui/ConfirmDialog";
import { Field, Input, PasswordInput } from "../../components/ui/FormInput";
import { useAuth } from "../../context/AuthContext";
import { AVATAR_PALETTE, COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import {
  getDefaultHomeRouteForUser,
  hasUserPermission,
} from "../../utils/permissions";

export default function ProfileScreen() {
  const {
    user,
    updateUser,
    refreshUser,
    logout,
    biometricAvailable,
    biometricEnabled,
    toggleBiometric,
  } = useAuth();
  const { confirm } = useAlert();

  // Personal details form state
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || "");
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || "#0B7A6B");
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsSuccess, setDetailsSuccess] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setPhone(user.phone || "");
      setJobTitle(user.jobTitle || "");
      setAvatarColor(user.avatarColor || "#0B7A6B");
    }
  }, [user]);

  const homeRoute = useMemo(() => getDefaultHomeRouteForUser(user), [user]);
  const hasDashboardAccess = hasUserPermission(user, "dashboard:view");
  const canMeetings = hasUserPermission(user, "meetings:view");
  const canActionItems = hasUserPermission(user, "action_items:view");

  const bottomTabs = useMemo(
    () =>
      [
        hasDashboardAccess
          ? {
              label: "Dashboard",
              route: "/(app)/(tabs)",
              icon: LayoutDashboard,
            }
          : null,
        canMeetings
          ? {
              label: "Meetings",
              route: "/(app)/(tabs)/meetings",
              icon: CalendarDays,
            }
          : null,
        canActionItems
          ? {
              label: "Actions",
              route: "/(app)/(tabs)/action-items",
              icon: ListChecks,
            }
          : null,
        canMeetings
          ? {
              label: "Calendar",
              route: "/(app)/(tabs)/calendar",
              icon: Calendar,
            }
          : null,
        {
          label: "More",
          route: "/(app)/(tabs)/more",
          icon: Menu,
        },
      ].filter(Boolean) as {
        label: string;
        route: string;
        icon: React.ComponentType<{ size?: number; color?: string }>;
      }[],
    [hasDashboardAccess, canMeetings, canActionItems]
  );

  const handleSaveDetails = async () => {
    setDetailsSuccess(null);
    setDetailsError(null);

    if (name.trim().length < 2) {
      setDetailsError("Full name must be at least 2 characters.");
      return;
    }

    setSavingDetails(true);
    try {
      const res = await authApi.updateProfile({
        name: name.trim(),
        phone: phone.trim() || null,
        jobTitle: jobTitle.trim() || null,
        avatarColor,
      });
      if (res.user) {
        updateUser(res.user);
      } else {
        await refreshUser();
      }
      setDetailsSuccess(res.message || "Personal details updated successfully.");

      const routerWithHistory = router as typeof router & {
        canGoBack?: () => boolean;
      };
      const landedWithoutHistory =
        typeof routerWithHistory.canGoBack === "function" &&
        !routerWithHistory.canGoBack();
      if (landedWithoutHistory) {
        const nextHome = getDefaultHomeRouteForUser(res.user ?? user);
        redirectTimerRef.current = setTimeout(() => {
          router.replace(nextHome as any);
        }, 650);
      }
    } catch (err: any) {
      setDetailsError(err?.message || "Failed to update profile details.");
    } finally {
      setSavingDetails(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordSuccess(null);
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      setPasswordSuccess(res.message || "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPasswordError(err?.message || "Failed to update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    const ok = await confirm({
      title: "Sign Out",
      message: "Sign out of Ahununu Meeting Portal on this device?",
      confirmLabel: "Sign Out",
      tone: "danger",
    });
    if (!ok) return;
    await logout();
    router.replace("/(auth)/login");
  };

  const permissions = user?.role?.permissions || [];

  const bodyContent = (
    <View style={styles.screenColumn}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: SPACING.xxl + 24 },
        ]}
        showsVerticalScrollIndicator
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Profile Summary Card */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={styles.avatarContainer}>
              <Avatar
                name={name || "User"}
                color={avatarColor}
                url={user?.avatarUrl}
                size="xl"
              />
              <View style={styles.onlineDot} />
            </View>
            <View style={styles.summaryInfo}>
              <View style={styles.nameRow}>
                <Text style={styles.profileName}>{name || "User Profile"}</Text>
              </View>
              {jobTitle ? (
                <Text style={styles.jobTitleBadge}>{jobTitle}</Text>
              ) : null}
              <View style={styles.emailRow}>
                <Mail size={13} color={COLORS.inkMuted} />
                <Text style={styles.emailText} numberOfLines={1}>
                  {user?.email}
                </Text>
              </View>
              <View style={styles.tagRow}>
                {user?.department ? (
                  <View style={styles.deptChip}>
                    <Building2 size={11} color={COLORS.inkMuted} />
                    <Text style={styles.deptChipText}>{user.department.name}</Text>
                  </View>
                ) : null}
                {user?.role ? (
                  <Badge tone="brand">
                    <Shield size={11} color={COLORS.brandDark} />
                    <Text style={styles.roleBadgeText}>{user.role.name}</Text>
                  </Badge>
                ) : null}
                <Badge tone="success">Active</Badge>
              </View>
            </View>
          </View>
        </Card>

        {/* Personal Details Form */}
        <Card>
          <CardHeader
            title="Personal Details"
            subtitle="Update how your profile appears in meetings and manifests"
            icon={<UserIcon size={18} color={COLORS.brand} />}
          />
          <View style={styles.cardBody}>
            {detailsSuccess ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={16} color={COLORS.success} />
                <Text style={styles.successText}>{detailsSuccess}</Text>
                <Pressable
                  onPress={() => router.replace(homeRoute as any)}
                  style={styles.successActionBtn}
                >
                  <Text style={styles.successActionText}>
                    {hasDashboardAccess ? "Open Dashboard" : "Open Portal"}
                  </Text>
                  <ArrowRight size={13} color={COLORS.brand} />
                </Pressable>
              </View>
            ) : null}
            {detailsError ? (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{detailsError}</Text>
              </View>
            ) : null}

            <Field label="Full Name" required>
              <Input
                value={name}
                onChangeText={setName}
                placeholder="e.g. Selam Kasu"
              />
            </Field>

            <Field label="Job Title">
              <Input
                value={jobTitle}
                onChangeText={setJobTitle}
                placeholder="e.g. Operations Coordinator"
              />
            </Field>

            <Field
              label="Work Email Address"
              hint="Company work email (managed by System Administrator)"
            >
              <Input value={user?.email || ""} editable={false} />
            </Field>

            <Field label="Contact Phone Number">
              <Input
                value={phone}
                onChangeText={setPhone}
                placeholder="+251 91 123 4567"
                keyboardType="phone-pad"
              />
            </Field>

            <View style={styles.paletteBlock}>
              <View style={styles.paletteLabelRow}>
                <Palette size={14} color={COLORS.brand} />
                <Text style={styles.paletteLabel}>Avatar Accent Color</Text>
              </View>
              <View style={styles.swatchRow}>
                {AVATAR_PALETTE.map((c) => {
                  const selected =
                    avatarColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <Pressable
                      key={c.hex}
                      onPress={() => setAvatarColor(c.hex)}
                      accessibilityLabel={c.name}
                      style={[
                        styles.swatch,
                        { backgroundColor: c.hex },
                        selected && styles.swatchSelected,
                      ]}
                    >
                      {selected ? <Check size={15} color={COLORS.white} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.formFooter}>
              <Button
                variant="primary"
                loading={savingDetails}
                onPress={handleSaveDetails}
              >
                Save Details
              </Button>
            </View>
          </View>
        </Card>

        {/* Biometric Security Option */}
        {biometricAvailable ? (
          <Card>
            <CardHeader
              title="Device Security"
              subtitle="Require Face ID or Fingerprint when reopening the app"
              icon={<Fingerprint size={18} color={COLORS.brand} />}
            />
            <View style={styles.switchRow}>
              <View style={styles.switchMeta}>
                <Text style={styles.switchTitle}>Biometric App Lock</Text>
                <Text style={styles.switchDesc}>
                  Protect your active session with device biometrics.
                </Text>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={(val) => {
                  toggleBiometric(val).catch(() => {});
                }}
                trackColor={{ false: COLORS.borderStrong, true: COLORS.brand }}
                thumbColor={COLORS.white}
              />
            </View>
          </Card>
        ) : null}

        {/* Security & Password Card */}
        <Card>
          <CardHeader
            title="Security & Password"
            subtitle="Update your password to keep your portal account secure"
            icon={<Lock size={18} color={COLORS.brand} />}
          />
          <View style={styles.cardBody}>
            {passwordSuccess ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={16} color={COLORS.success} />
                <Text style={styles.successText}>{passwordSuccess}</Text>
              </View>
            ) : null}
            {passwordError ? (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{passwordError}</Text>
              </View>
            ) : null}

            <Field label="Current Password" required>
              <PasswordInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Enter current password"
              />
            </Field>

            <Field label="New Password (min 6 characters)" required>
              <PasswordInput
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Enter new password"
                autoComplete="new-password"
              />
            </Field>

            <Field label="Confirm New Password" required>
              <PasswordInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Repeat new password"
                autoComplete="new-password"
              />
            </Field>

            <View style={styles.formFooter}>
              <Button
                variant="primary"
                loading={savingPassword}
                onPress={handleChangePassword}
              >
                Update Password
              </Button>
            </View>
          </View>
        </Card>

        {/* Access & Role Summary */}
        <Card>
          <CardHeader
            title="Access & Role"
            subtitle="Your system assigned permissions and department"
            icon={<Shield size={18} color={COLORS.brand} />}
          />
          <View style={styles.cardBody}>
            <View style={styles.roleBox}>
              <View style={styles.roleTop}>
                <Text style={styles.roleCaption}>Assigned Role</Text>
                <Badge tone="brand">{user?.role?.name || "Member"}</Badge>
              </View>
              <Text style={styles.roleDesc}>
                {user?.role?.description ||
                  "Standard access permissions for Ahununu Logistics staff."}
              </Text>
            </View>

            {user?.department ? (
              <View style={styles.deptInfoBox}>
                <View style={styles.deptInfoRow}>
                  <Text style={styles.roleCaption}>Department</Text>
                  <Text style={styles.deptValue}>{user.department.name}</Text>
                </View>
                {user.department.code ? (
                  <View style={styles.deptInfoRow}>
                    <Text style={styles.roleCaption}>Code</Text>
                    <Text style={styles.deptCode}>{user.department.code}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.permHeader}>
              <Sparkles size={13} color={COLORS.brand} />
              <Text style={styles.permTitle}>
                Active Permissions ({permissions.length})
              </Text>
            </View>
            <View style={styles.permGrid}>
              {permissions.length > 0 ? (
                permissions.map((p) => (
                  <View key={p} style={styles.permPill}>
                    <Text style={styles.permPillText}>{p}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.roleDesc}>Standard view privileges</Text>
              )}
            </View>
          </View>
        </Card>

        {/* Sign Out */}
        <Button
          variant="danger"
          fullWidth
          onPress={handleSignOut}
          icon={<LogOut size={16} color={COLORS.white} />}
        >
          Sign Out
        </Button>
      </ScrollView>

      {/* Bottom Portal Navigation Bar */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 8) },
        ]}
      >
        {bottomTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Pressable
              key={tab.route}
              onPress={() => router.replace(tab.route as any)}
              style={styles.bottomTabBtn}
              accessibilityLabel={tab.label}
            >
              <Icon size={20} color={COLORS.inkMuted} />
              <Text style={styles.bottomTabLabel} numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (Platform.OS === "web") {
    return <View style={styles.webRoot}>{bodyContent}</View>;
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {bodyContent}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minHeight: 0 },
  webRoot: {
    flex: 1,
    minHeight: 0,
    width: "100%",
    overflow: "hidden",
  },
  screenColumn: {
    flex: 1,
    minHeight: 0,
  },
  container: {
    flex: 1,
    minHeight: 0,
    backgroundColor: COLORS.canvas,
  },
  content: { padding: SPACING.lg, gap: SPACING.lg, paddingBottom: 48 },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    minHeight: 62,
  },
  bottomTabBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 2,
  },
  bottomTabLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  summaryCard: { padding: SPACING.lg },
  summaryRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.lg },
  avatarContainer: { position: "relative" },
  onlineDot: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.success,
    borderWidth: 2.5,
    borderColor: COLORS.surface,
  },
  summaryInfo: { flex: 1, minWidth: 0, gap: 4 },
  nameRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  profileName: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.ink },
  jobTitleBadge: {
    alignSelf: "flex-start",
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkSecondary,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.sm,
  },
  emailRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  emailText: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkMuted, flex: 1 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  deptChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  deptChipText: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.inkBody },
  roleBadgeText: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.brandDark },
  cardBody: { padding: SPACING.lg, gap: SPACING.md },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  successText: { flex: 1, minWidth: 160, fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.successText },
  successActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  successActionText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.brand,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  errorText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.dangerText },
  paletteBlock: { gap: 8, marginTop: 4 },
  paletteLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  paletteLabel: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkSecondary },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchSelected: {
    borderWidth: 3,
    borderColor: COLORS.surface,
    shadowColor: COLORS.brand,
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  formFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
    paddingTop: SPACING.md,
    alignItems: "flex-end",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  switchMeta: { flex: 1, gap: 2 },
  switchTitle: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.ink },
  switchDesc: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  roleBox: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
    padding: SPACING.md,
    gap: 6,
  },
  roleTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  roleCaption: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  roleDesc: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkBody, lineHeight: 18 },
  deptInfoBox: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 8,
  },
  deptInfoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  deptValue: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.ink },
  deptCode: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkBody },
  permHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  permTitle: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.inkSecondary },
  permGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  permPill: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  permPillText: { fontFamily: FONTS.mono, fontSize: 10.5, color: COLORS.inkBody },
});
