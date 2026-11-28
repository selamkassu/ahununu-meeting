import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Mail,
  Server,
  Sparkles,
} from "lucide-react-native";
import { authApi } from "../../api/auth.api";
import { getApiBaseUrl, setRuntimeApiBaseUrl } from "../../api/client";
import { GoogleAuthButton } from "../../components/auth/GoogleAuthButton";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field, Input, PasswordInput } from "../../components/ui/FormInput";
import { Logo } from "../../components/ui/Logo";
import { ModalSheet } from "../../components/ui/ModalSheet";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { setApiOverrideUrl } from "../../lib/storage";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { DepartmentOption, User } from "../../types";
import {
  getDefaultHomeRoute,
  getDefaultHomeRouteForUser,
} from "../../utils/permissions";

export default function LoginScreen() {
  const { login, register, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<"signin" | "signup">("signin");

  // Sign In fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Sign Up fields
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regDepartmentId, setRegDepartmentId] = useState("");
  const [regJobTitle, setRegJobTitle] = useState("");
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [deptPickerOpen, setDeptPickerOpen] = useState(false);

  // Submission feedback
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestSignUp, setSuggestSignUp] = useState(false);

  // Forgot password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);

  // Pending approval modal
  const [pendingOpen, setPendingOpen] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  // Server URL diagnostics modal (helpful for LAN/Emulator testing)
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(getApiBaseUrl());

  useEffect(() => {
    authApi
      .getPublicDepartments()
      .then((list) => {
        if (Array.isArray(list)) setDepartments(list);
      })
      .catch(() => {});
  }, []);

  const navigateHome = (authenticatedUser?: User | null) => {
    const target = authenticatedUser
      ? getDefaultHomeRouteForUser(authenticatedUser)
      : getDefaultHomeRoute(hasPermission);
    router.replace(target as any);
  };

  const handleSignIn = async () => {
    setError(null);
    setSuggestSignUp(false);
    if (!email.trim() || !password) {
      setError("Enter your work email/username and password.");
      return;
    }
    setSubmitting(true);
    try {
      const signedInUser = await login(email.trim(), password);
      navigateHome(signedInUser);
    } catch (err: any) {
      setError(err?.message || "Invalid work email or password. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async () => {
    setError(null);
    setSuggestSignUp(false);
    if (regName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setError("Enter a valid work email address.");
      return;
    }
    if (regPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        departmentId: regDepartmentId || undefined,
        jobTitle: regJobTitle.trim() || undefined,
      });
      if (res?.isPending) {
        setPendingMessage(
          res.message ||
            "Your registration was received and is pending administrator approval and role assignment."
        );
        setPendingOpen(true);
        setActiveTab("signin");
        setRegPassword("");
      } else {
        navigateHome(res?.user);
      }
    } catch (err: any) {
      setError(err?.message || "Account creation failed. Please check your information.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = (
    isNewUser: boolean,
    isPending?: boolean,
    message?: string,
    googleUser?: User
  ) => {
    if (isPending) {
      setPendingMessage(
        message ||
          "Your Google sign-up was received and is awaiting administrator approval and role assignment."
      );
      setPendingOpen(true);
      setActiveTab("signin");
      return;
    }
    if (isNewUser) {
      showToast("Welcome to Ahununu Logistics Portal!", "success");
    }
    navigateHome(googleUser);
  };

  const handleGoogleError = (msg: string) => {
    setError(msg);
    if (
      msg.toLowerCase().includes("no existing account") ||
      msg.toLowerCase().includes("sign up")
    ) {
      setSuggestSignUp(true);
    }
  };

  const openForgot = () => {
    setForgotEmail(email.includes("@") ? email.trim() : "");
    setForgotError(null);
    setForgotSuccess(null);
    setForgotOpen(true);
  };

  const submitForgot = async () => {
    setForgotError(null);
    setForgotSuccess(null);
    const trimmed = forgotEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setForgotError("Enter a valid work email address.");
      return;
    }
    setForgotSubmitting(true);
    try {
      const res = await authApi.forgotPassword(trimmed);
      setForgotSuccess(
        res?.message ||
          "A password reset link has been sent to your work email. Check your inbox."
      );
    } catch (err: any) {
      setForgotError(err?.message || "Failed to send password reset link.");
    } finally {
      setForgotSubmitting(false);
    }
  };

  const saveServerUrl = async () => {
    const cleaned = serverUrlInput.trim();
    await setApiOverrideUrl(cleaned || null);
    setRuntimeApiBaseUrl(cleaned || null);
    setServerModalOpen(false);
    showToast(`API endpoint set to ${getApiBaseUrl()}`, "info");
    authApi
      .getPublicDepartments()
      .then((list) => {
        if (Array.isArray(list)) setDepartments(list);
      })
      .catch(() => {});
  };

  const selectedDept = departments.find((d) => d.id === regDepartmentId);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            {/* Brand Header */}
            <View style={styles.brandBlock}>
              <Logo size={46} withText textVariant="dark" />
              <Text style={styles.portalDesc}>
                Meeting Management & Executive Decision Portal
              </Text>
            </View>

            {/* Sign In / Sign Up Switcher */}
            <View style={styles.tabBar}>
              <Pressable
                onPress={() => {
                  setActiveTab("signin");
                  setError(null);
                  setSuggestSignUp(false);
                }}
                style={[styles.tabBtn, activeTab === "signin" && styles.tabBtnActive]}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === "signin" && styles.tabTextActive,
                  ]}
                >
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setActiveTab("signup");
                  setError(null);
                  setSuggestSignUp(false);
                }}
                style={[styles.tabBtn, activeTab === "signup" && styles.tabBtnActive]}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === "signup" && styles.tabTextActive,
                  ]}
                >
                  Sign Up
                </Text>
              </Pressable>
            </View>

            {activeTab === "signin" ? (
              <View style={styles.formStack}>
                <GoogleAuthButton
                  mode="signin"
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                />

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or with work credentials</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Field label="Work Email or Username" required>
                  <Input
                    value={email}
                    onChangeText={setEmail}
                    placeholder="name@ahununulogistics.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    editable={!submitting}
                  />
                </Field>

                <Field label="Password" required>
                  <PasswordInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    editable={!submitting}
                  />
                </Field>

                <View style={styles.forgotRow}>
                  <Pressable onPress={openForgot} hitSlop={8}>
                    <Text style={styles.linkText}>Forgot password?</Text>
                  </Pressable>
                </View>

                {error ? (
                  <View style={styles.errorStack}>
                    <View style={styles.errorBanner}>
                      <AlertCircle size={16} color={COLORS.danger} />
                      <Text style={styles.errorBannerText}>{error}</Text>
                    </View>
                    {suggestSignUp ? (
                      <Pressable
                        onPress={() => {
                          setActiveTab("signup");
                          setError(null);
                          setSuggestSignUp(false);
                        }}
                      >
                        <Text style={styles.suggestLink}>
                          Create a new account with Google
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                <Button
                  variant="primary"
                  fullWidth
                  loading={submitting}
                  onPress={handleSignIn}
                >
                  Sign In
                </Button>

                <View style={styles.footerPrompt}>
                  <Text style={styles.footerMuted}>Need a portal account? </Text>
                  <Pressable
                    onPress={() => {
                      setActiveTab("signup");
                      setError(null);
                      setSuggestSignUp(false);
                    }}
                  >
                    <Text style={styles.linkText}>Sign up</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.formStack}>
                <GoogleAuthButton
                  mode="signup"
                  departmentId={regDepartmentId || undefined}
                  jobTitle={regJobTitle.trim() || undefined}
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                />

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or register with work email</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Field label="Full Name" required>
                  <Input
                    value={regName}
                    onChangeText={setRegName}
                    placeholder="e.g. Abebe Kebede"
                    editable={!submitting}
                  />
                </Field>

                <Field label="Work Email Address" required>
                  <Input
                    value={regEmail}
                    onChangeText={setRegEmail}
                    placeholder="name@ahununulogistics.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    editable={!submitting}
                  />
                </Field>

                <Field label="Password (min. 6 characters)" required>
                  <PasswordInput
                    value={regPassword}
                    onChangeText={setRegPassword}
                    placeholder="Create a secure password"
                    autoComplete="new-password"
                    editable={!submitting}
                  />
                </Field>

                <Field label="Department (Optional)">
                  <Pressable
                    onPress={() => setDeptPickerOpen(true)}
                    style={styles.selectBtn}
                  >
                    <Building2 size={16} color={COLORS.inkMuted} />
                    <Text
                      style={[
                        styles.selectText,
                        !selectedDept && { color: COLORS.inkSubtle },
                      ]}
                      numberOfLines={1}
                    >
                      {selectedDept
                        ? `${selectedDept.name} (${selectedDept.code})`
                        : "Select department..."}
                    </Text>
                    <ChevronDown size={16} color={COLORS.inkMuted} />
                  </Pressable>
                </Field>

                <Field label="Job Title (Optional)">
                  <Input
                    value={regJobTitle}
                    onChangeText={setRegJobTitle}
                    placeholder="e.g. Operations Officer"
                    editable={!submitting}
                  />
                </Field>

                {error ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={16} color={COLORS.danger} />
                    <Text style={styles.errorBannerText}>{error}</Text>
                  </View>
                ) : null}

                <Button
                  variant="primary"
                  fullWidth
                  loading={submitting}
                  onPress={handleSignUp}
                >
                  Create Account
                </Button>

                <View style={styles.footerPrompt}>
                  <Text style={styles.footerMuted}>Already registered? </Text>
                  <Pressable
                    onPress={() => {
                      setActiveTab("signin");
                      setError(null);
                    }}
                  >
                    <Text style={styles.linkText}>Sign in</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </Card>

          {/* Auxiliary links */}
          <View style={styles.bottomLinks}>
            <Pressable
              onPress={() => router.push("/(auth)/reset-password")}
              hitSlop={8}
            >
              <Text style={styles.subtleAction}>Have a reset token?</Text>
            </Pressable>
            <Text style={styles.dot}>·</Text>
            <Pressable
              onPress={() => {
                setServerUrlInput(getApiBaseUrl());
                setServerModalOpen(true);
              }}
              hitSlop={8}
              style={styles.serverBtn}
            >
              <Server size={12} color={COLORS.inkMuted} />
              <Text style={styles.subtleAction}>Server URL</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Department Picker Modal */}
      <ModalSheet
        open={deptPickerOpen}
        onClose={() => setDeptPickerOpen(false)}
        title="Select Department"
      >
        <Pressable
          onPress={() => {
            setRegDepartmentId("");
            setDeptPickerOpen(false);
          }}
          style={[
            styles.deptRow,
            !regDepartmentId && styles.deptRowActive,
          ]}
        >
          <Text style={styles.deptTitle}>None / Select later</Text>
        </Pressable>
        {departments.map((d) => {
          const active = d.id === regDepartmentId;
          return (
            <Pressable
              key={d.id}
              onPress={() => {
                setRegDepartmentId(d.id);
                setDeptPickerOpen(false);
              }}
              style={[styles.deptRow, active && styles.deptRowActive]}
            >
              <Text style={styles.deptTitle}>{d.name}</Text>
              <Text style={styles.deptCode}>{d.code}</Text>
            </Pressable>
          );
        })}
      </ModalSheet>

      {/* Pending Approval Modal */}
      <ModalSheet
        open={pendingOpen}
        onClose={() => setPendingOpen(false)}
        title="Registration Submitted"
        footer={
          <Button
            variant="primary"
            fullWidth
            onPress={() => setPendingOpen(false)}
          >
            Back to Sign In
          </Button>
        }
      >
        <View style={styles.pendingBox}>
          <View style={styles.pendingIcon}>
            <Sparkles size={20} color={COLORS.warning} />
          </View>
          <View style={styles.pendingTextCol}>
            <Text style={styles.pendingTitle}>
              Account Awaiting Administrator Approval
            </Text>
            <Text style={styles.pendingBody}>
              {pendingMessage ||
                "Your registration was received with Status Pending and Role Unassigned until approved by an administrator."}
            </Text>
          </View>
        </View>
      </ModalSheet>

      {/* Forgot Password Modal */}
      <ModalSheet
        open={forgotOpen}
        onClose={() => !forgotSubmitting && setForgotOpen(false)}
        title="Reset Your Password"
      >
        <View style={styles.infoBanner}>
          <Mail size={18} color={COLORS.brand} />
          <Text style={styles.infoBannerText}>
            Enter your registered work email address to receive a password reset link.
          </Text>
        </View>

        {forgotSuccess ? (
          <View style={styles.formStack}>
            <View style={styles.successBanner}>
              <CheckCircle2 size={18} color={COLORS.success} />
              <Text style={styles.successBannerText}>{forgotSuccess}</Text>
            </View>
            <Button
              variant="primary"
              fullWidth
              onPress={() => setForgotOpen(false)}
            >
              Back to Sign In
            </Button>
          </View>
        ) : (
          <View style={styles.formStack}>
            <Field label="Work Email Address" required>
              <Input
                value={forgotEmail}
                onChangeText={(v) => {
                  setForgotEmail(v);
                  if (forgotError) setForgotError(null);
                }}
                placeholder="name@ahununulogistics.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
              />
            </Field>
            {forgotError ? (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color={COLORS.danger} />
                <Text style={styles.errorBannerText}>{forgotError}</Text>
              </View>
            ) : null}
            <View style={styles.modalBtnRow}>
              <Button
                variant="secondary"
                onPress={() => setForgotOpen(false)}
                disabled={forgotSubmitting}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={forgotSubmitting}
                onPress={submitForgot}
              >
                Send Reset Link
              </Button>
            </View>
          </View>
        )}
      </ModalSheet>

      {/* Server URL Override Modal */}
      <ModalSheet
        open={serverModalOpen}
        onClose={() => setServerModalOpen(false)}
        title="API Server Endpoint"
        subtitle="Configure backend address for emulator or physical device testing"
      >
        <Field
          label="Backend API Base URL"
          hint="Android Emulator: http://10.0.2.2:4010/api · LAN Device: http://192.168.x.x:4010/api"
        >
          <Input
            value={serverUrlInput}
            onChangeText={setServerUrlInput}
            placeholder="http://10.0.2.2:4010/api"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Field>
        <View style={styles.modalBtnRow}>
          <Button
            variant="secondary"
            onPress={() => {
              setServerUrlInput("");
            }}
          >
            Reset Default
          </Button>
          <Button variant="primary" onPress={saveServerUrl}>
            Save Endpoint
          </Button>
        </View>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  card: {
    padding: SPACING.xl,
    gap: SPACING.lg,
  },
  brandBlock: {
    alignItems: "center",
    gap: 6,
  },
  portalDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
    textAlign: "center",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.lg,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADII.md,
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: COLORS.surface,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  tabText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  tabTextActive: {
    fontFamily: FONTS.bold,
    color: COLORS.ink,
  },
  formStack: {
    gap: SPACING.md,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.inkSubtle,
  },
  forgotRow: {
    alignItems: "flex-end",
    marginTop: -4,
  },
  linkText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.brand,
  },
  errorStack: {
    gap: 6,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.dangerText,
    lineHeight: 18,
  },
  suggestLink: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.brand,
    textAlign: "center",
  },
  footerPrompt: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 4,
  },
  footerMuted: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.inkMuted,
  },
  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
  },
  selectText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.ink,
  },
  deptRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deptRowActive: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  deptTitle: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.ink,
  },
  deptCode: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  pendingBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  pendingIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    backgroundColor: "rgba(217, 119, 6, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  pendingTextCol: {
    flex: 1,
    gap: 4,
  },
  pendingTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.warningText,
  },
  pendingBody: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.warningText,
    lineHeight: 18,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: "rgba(11, 122, 107, 0.25)",
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  infoBannerText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.inkBody,
    lineHeight: 18,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  successBannerText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.successText,
    lineHeight: 18,
  },
  modalBtnRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: SPACING.sm,
    marginTop: 4,
  },
  bottomLinks: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    paddingBottom: SPACING.md,
  },
  subtleAction: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  dot: {
    color: COLORS.inkSubtle,
  },
  serverBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
});
