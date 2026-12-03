import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Mail,
  Server,
  Sparkles,
} from "lucide-react-native";
import { authApi } from "../../api/auth.api";
import { getApiBaseUrl, setRuntimeApiBaseUrl } from "../../api/client";
import { GoogleAuthButton } from "../../components/auth/GoogleAuthButton";
import { Button } from "../../components/ui/Button";
import { Field, Input } from "../../components/ui/FormInput";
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

const LOGIN_PALETTE = {
  heroBg: "#08493F",
  heroAccent: "#AED580",
  sheetBg: "#F6F4EE",
  inputBg: "#FFFFFF",
  inputBorder: "#BFC7C3",
  brandCta: "#0B7A6B",
  inkDark: "#131D1B",
  inkMuted: "#6E7774",
  placeholder: "#737B78",
} as const;

function SheetField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function SheetInput({
  editable = true,
  style,
  ...props
}: TextInputProps) {
  return (
    <TextInput
      editable={editable}
      placeholderTextColor={LOGIN_PALETTE.placeholder}
      style={[styles.textInput, !editable && styles.textInputDisabled, style]}
      {...props}
    />
  );
}

function SheetPasswordInput({
  label,
  value,
  onChangeText,
  placeholder,
  editable = true,
  autoComplete = "current-password",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  editable?: boolean;
  autoComplete?: TextInputProps["autoComplete"];
}) {
  const [visible, setVisible] = useState(false);

  return (
    <SheetField label={label}>
      <View style={styles.passwordWrap}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={LOGIN_PALETTE.placeholder}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          editable={editable}
          style={[
            styles.textInput,
            styles.passwordInput,
            !editable && styles.textInputDisabled,
          ]}
        />
        <Pressable
          onPress={() => setVisible((prev) => !prev)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={visible ? "Hide password" : "Show password"}
          style={styles.eyeButton}
        >
          {visible ? (
            <EyeOff size={18} color={LOGIN_PALETTE.inkMuted} />
          ) : (
            <Eye size={18} color={LOGIN_PALETTE.inkMuted} />
          )}
        </Pressable>
      </View>
    </SheetField>
  );
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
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
      .catch(() => { });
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
      .catch(() => { });
  };

  const selectedDept = departments.find((d) => d.id === regDepartmentId);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <View
        pointerEvents="none"
        style={[
          styles.heroTopBackdrop,
          { height: Math.max(insets.top + 160, 220) },
        ]}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          {/* Deep Pine Hero Header */}
          <View
            style={[
              styles.hero,
              { paddingTop: Math.max(insets.top, 18) + 26 },
            ]}
          >
            <View style={styles.contentColumn}>
              <Text style={styles.heroBrand}>Ahununu Logistics</Text>
              <Text
                style={styles.heroTitle}
                accessibilityLabel="Meetings that end in decisions."
              >
                {"Meetings that end\nin decisions"}
                <Text style={styles.heroDot}>.</Text>
              </Text>
            </View>
          </View>

          {/* Curved Warm Cream Sheet */}
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 20) + 18 },
            ]}
          >
            <View style={[styles.contentColumn, styles.sheetInner]}>
              {activeTab === "signin" ? (
                <>
                  <View style={styles.formStack}>
                    <SheetField label="Work email">
                      <SheetInput
                        value={email}
                        onChangeText={setEmail}
                        placeholder="name@ahununulogistics.com"
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        autoComplete="email"
                        editable={!submitting}
                      />
                    </SheetField>

                    <View>
                      <SheetPasswordInput
                        label="Password"
                        value={password}
                        onChangeText={setPassword}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        editable={!submitting}
                      />
                      <View style={styles.forgotRow}>
                        <Pressable onPress={openForgot} hitSlop={8}>
                          <Text style={styles.forgotLink}>Forgot password?</Text>
                        </Pressable>
                      </View>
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

                    <Pressable
                      onPress={handleSignIn}
                      disabled={submitting}
                      accessibilityRole="button"
                      accessibilityLabel="Sign In"
                      style={({ pressed }) => [
                        styles.primaryCta,
                        submitting && styles.primaryCtaDisabled,
                        pressed && !submitting && styles.primaryCtaPressed,
                      ]}
                    >
                      {submitting ? (
                        <ActivityIndicator size="small" color={COLORS.white} />
                      ) : null}
                      <Text style={styles.primaryCtaText}>Sign In</Text>
                    </Pressable>

                    <Text style={styles.orText}>or</Text>

                    <GoogleAuthButton
                      mode="signin"
                      appearance="loginSheet"
                      label="Continue with Google"
                      onSuccess={handleGoogleSuccess}
                      onError={handleGoogleError}
                    />
                  </View>

                  <View style={styles.footerSection}>
                    <View style={styles.footerPrompt}>
                      <Text style={styles.footerMuted}>New here? </Text>
                      <Pressable
                        onPress={() => {
                          setActiveTab("signup");
                          setError(null);
                          setSuggestSignUp(false);
                        }}
                        hitSlop={8}
                      >
                        <Text style={styles.footerBrandLink}>Sign Up</Text>
                      </Pressable>
                    </View>

                    <View style={styles.utilityLinks}>
                      <Pressable
                        onPress={() => router.push("/(auth)/reset-password")}
                        hitSlop={8}
                      >
                        <Text style={styles.subtleAction}>Have a reset token?</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setServerUrlInput(getApiBaseUrl());
                          setServerModalOpen(true);
                        }}
                        hitSlop={8}
                        style={styles.serverBtn}
                      >
                        <Server size={12} color={LOGIN_PALETTE.inkMuted} />
                        <Text style={styles.subtleAction}>Server URL</Text>
                      </Pressable>
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.formStack}>
                    <View style={styles.signUpHeaderRow}>
                      <Text style={styles.signUpTitle}>Create your account</Text>
                      <Pressable
                        onPress={() => {
                          setActiveTab("signin");
                          setError(null);
                          setSuggestSignUp(false);
                        }}
                        hitSlop={8}
                      >
                        <Text style={styles.forgotLink}>Sign In</Text>
                      </Pressable>
                    </View>

                    <SheetField label="Full Name">
                      <SheetInput
                        value={regName}
                        onChangeText={setRegName}
                        placeholder="e.g. Abebe Kebede"
                        editable={!submitting}
                      />
                    </SheetField>

                    <SheetField label="Work email">
                      <SheetInput
                        value={regEmail}
                        onChangeText={setRegEmail}
                        placeholder="name@ahununulogistics.com"
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        editable={!submitting}
                      />
                    </SheetField>

                    <SheetPasswordInput
                      label="Password (min. 6 characters)"
                      value={regPassword}
                      onChangeText={setRegPassword}
                      placeholder="Create a secure password"
                      autoComplete="new-password"
                      editable={!submitting}
                    />

                    <SheetField label="Department (Optional)">
                      <Pressable
                        onPress={() => setDeptPickerOpen(true)}
                        style={styles.selectBtn}
                      >
                        <Building2 size={16} color={LOGIN_PALETTE.inkMuted} />
                        <Text
                          style={[
                            styles.selectText,
                            !selectedDept && styles.selectPlaceholder,
                          ]}
                          numberOfLines={1}
                        >
                          {selectedDept
                            ? `${selectedDept.name} (${selectedDept.code})`
                            : "Select department..."}
                        </Text>
                        <ChevronDown size={16} color={LOGIN_PALETTE.inkMuted} />
                      </Pressable>
                    </SheetField>

                    <SheetField label="Job Title (Optional)">
                      <SheetInput
                        value={regJobTitle}
                        onChangeText={setRegJobTitle}
                        placeholder="e.g. Operations Officer"
                        editable={!submitting}
                      />
                    </SheetField>

                    {error ? (
                      <View style={styles.errorBanner}>
                        <AlertCircle size={16} color={COLORS.danger} />
                        <Text style={styles.errorBannerText}>{error}</Text>
                      </View>
                    ) : null}

                    <Pressable
                      onPress={handleSignUp}
                      disabled={submitting}
                      accessibilityRole="button"
                      accessibilityLabel="Create Account"
                      style={({ pressed }) => [
                        styles.primaryCta,
                        submitting && styles.primaryCtaDisabled,
                        pressed && !submitting && styles.primaryCtaPressed,
                      ]}
                    >
                      {submitting ? (
                        <ActivityIndicator size="small" color={COLORS.white} />
                      ) : null}
                      <Text style={styles.primaryCtaText}>Create Account</Text>
                    </Pressable>

                    <Text style={styles.orText}>or</Text>

                    <GoogleAuthButton
                      mode="signup"
                      appearance="loginSheet"
                      label="Continue with Google"
                      departmentId={regDepartmentId || undefined}
                      jobTitle={regJobTitle.trim() || undefined}
                      onSuccess={handleGoogleSuccess}
                      onError={handleGoogleError}
                    />
                  </View>

                  <View style={styles.footerSection}>
                    <View style={styles.footerPrompt}>
                      <Text style={styles.footerMuted}>Already registered? </Text>
                      <Pressable
                        onPress={() => {
                          setActiveTab("signin");
                          setError(null);
                        }}
                        hitSlop={8}
                      >
                        <Text style={styles.footerBrandLink}>Back to Sign In</Text>
                      </Pressable>
                    </View>

                    <View style={styles.utilityLinks}>
                      <Pressable
                        onPress={() => {
                          setServerUrlInput(getApiBaseUrl());
                          setServerModalOpen(true);
                        }}
                        hitSlop={8}
                        style={styles.serverBtn}
                      >
                        <Server size={12} color={LOGIN_PALETTE.inkMuted} />
                        <Text style={styles.subtleAction}>Server URL</Text>
                      </Pressable>
                    </View>
                  </View>
                </>
              )}
            </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: LOGIN_PALETTE.sheetBg,
  },
  heroTopBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: LOGIN_PALETTE.heroBg,
  },
  scroll: {
    flexGrow: 1,
  },
  contentColumn: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  hero: {
    width: "100%",
    backgroundColor: LOGIN_PALETTE.heroBg,
    paddingHorizontal: 24,
    paddingBottom: 52,
  },
  heroBrand: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: LOGIN_PALETTE.heroAccent,
    marginBottom: 16,
  },
  heroTitle: {
    fontFamily: FONTS.bold,
    fontSize: 31,
    lineHeight: 37,
    letterSpacing: -0.6,
    color: COLORS.white,
  },
  heroDot: {
    color: LOGIN_PALETTE.heroAccent,
  },
  sheet: {
    flexGrow: 1,
    width: "100%",
    marginTop: -26,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: LOGIN_PALETTE.sheetBg,
    paddingHorizontal: 24,
    paddingTop: 28,
  },
  sheetInner: {
    flexGrow: 1,
    justifyContent: "space-between",
  },
  formStack: {
    gap: 16,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: LOGIN_PALETTE.inkDark,
  },
  textInput: {
    height: 48,
    backgroundColor: LOGIN_PALETTE.inputBg,
    borderWidth: 1,
    borderColor: LOGIN_PALETTE.inputBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontFamily: FONTS.regular,
    fontSize: 14.5,
    color: LOGIN_PALETTE.inkDark,
  },
  textInputDisabled: {
    backgroundColor: COLORS.surfaceSubtle,
    color: LOGIN_PALETTE.inkMuted,
  },
  passwordWrap: {
    position: "relative",
    justifyContent: "center",
  },
  passwordInput: {
    paddingRight: 44,
  },
  eyeButton: {
    position: "absolute",
    right: 12,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  forgotRow: {
    alignItems: "flex-end",
    marginTop: 10,
  },
  forgotLink: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: LOGIN_PALETTE.brandCta,
  },
  primaryCta: {
    width: "100%",
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: LOGIN_PALETTE.brandCta,
    borderRadius: 12,
    marginTop: 2,
  },
  primaryCtaPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  primaryCtaDisabled: {
    opacity: 0.55,
  },
  primaryCtaText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.white,
  },
  orText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: LOGIN_PALETTE.inkMuted,
    textAlign: "center",
    marginVertical: 2,
  },
  signUpHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  signUpTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: LOGIN_PALETTE.inkDark,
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
    color: LOGIN_PALETTE.brandCta,
    textAlign: "center",
  },
  footerSection: {
    paddingTop: 28,
    gap: 12,
    alignItems: "center",
  },
  footerPrompt: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  footerMuted: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: LOGIN_PALETTE.inkMuted,
  },
  footerBrandLink: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: LOGIN_PALETTE.brandCta,
  },
  utilityLinks: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 22,
  },
  subtleAction: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: LOGIN_PALETTE.inkMuted,
  },
  serverBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  selectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: LOGIN_PALETTE.inputBg,
    borderWidth: 1,
    borderColor: LOGIN_PALETTE.inputBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  selectText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 14.5,
    color: LOGIN_PALETTE.inkDark,
  },
  selectPlaceholder: {
    color: LOGIN_PALETTE.placeholder,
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
});
