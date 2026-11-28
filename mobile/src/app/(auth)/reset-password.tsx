import React, { useState } from "react";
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
import { router, useLocalSearchParams } from "expo-router";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react-native";
import { authApi } from "../../api/auth.api";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field, Input, PasswordInput } from "../../components/ui/FormInput";
import { Logo } from "../../components/ui/Logo";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";

export default function ResetPasswordScreen() {
  const { token: paramToken } = useLocalSearchParams<{ token?: string }>();
  const [token, setToken] = useState(paramToken || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    if (!token.trim()) {
      setError("Paste the password reset token from your email link.");
      return;
    }
    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await authApi.resetPassword(token.trim(), newPassword);
      setSuccess(true);
    } catch (err: any) {
      setError(err?.message || "Failed to reset password. The token may have expired.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card style={styles.card}>
            <View style={styles.logoWrap}>
              <Logo size={42} withText textVariant="dark" />
            </View>

            <View style={styles.headerBlock}>
              <View style={styles.iconCircle}>
                <KeyRound size={22} color={COLORS.brand} />
              </View>
              <Text style={styles.title}>Set New Password</Text>
              <Text style={styles.subtitle}>
                Choose a new password for your Ahununu Logistics account.
              </Text>
            </View>

            {success ? (
              <View style={styles.stack}>
                <View style={styles.successBox}>
                  <CheckCircle2 size={18} color={COLORS.success} />
                  <View style={styles.successTextCol}>
                    <Text style={styles.successTitle}>Password Reset Complete</Text>
                    <Text style={styles.successBody}>
                      Your password has been updated. Sign in with your new credentials.
                    </Text>
                  </View>
                </View>
                <Button
                  variant="primary"
                  fullWidth
                  onPress={() => router.replace("/(auth)/login")}
                >
                  Sign In Now
                </Button>
              </View>
            ) : (
              <View style={styles.stack}>
                {!paramToken ? (
                  <Field label="Reset Token" required hint="Paste the ?token=... value from your reset email">
                    <Input
                      value={token}
                      onChangeText={setToken}
                      placeholder="Paste reset token"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </Field>
                ) : null}

                <Field label="New Password" required>
                  <PasswordInput
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="At least 6 characters"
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

                {error ? (
                  <View style={styles.errorBox}>
                    <AlertCircle size={16} color={COLORS.danger} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                <Button
                  variant="primary"
                  fullWidth
                  loading={submitting}
                  onPress={handleSubmit}
                >
                  Update Password
                </Button>

                <Pressable
                  onPress={() => router.replace("/(auth)/login")}
                  style={styles.backRow}
                >
                  <ArrowLeft size={14} color={COLORS.inkMuted} />
                  <Text style={styles.backText}>Back to Sign In</Text>
                </Pressable>
              </View>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: COLORS.canvas },
  scroll: { flexGrow: 1, justifyContent: "center", padding: SPACING.lg },
  card: { padding: SPACING.xl, gap: SPACING.lg },
  logoWrap: { alignItems: "center" },
  headerBlock: { alignItems: "center", gap: 6 },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.full,
    backgroundColor: COLORS.brandSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: { fontFamily: FONTS.bold, fontSize: 19, color: COLORS.ink },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.inkMuted,
    textAlign: "center",
  },
  stack: { gap: SPACING.md },
  successBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  successTextCol: { flex: 1, gap: 2 },
  successTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.successText },
  successBody: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.successText, lineHeight: 18 },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  errorText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.dangerText },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingTop: 6,
  },
  backText: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.inkMuted },
});
