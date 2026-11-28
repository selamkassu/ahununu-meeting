import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { getApiBaseUrl, setRuntimeApiBaseUrl } from "../../api/client";
import { notificationsApi } from "../../api/notifications.api";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { Field, Input } from "../../components/ui/FormInput";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { setApiOverrideUrl } from "../../lib/storage";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";

function SettingsContent() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canEdit =
    hasPermission("settings:edit") || hasPermission("ADMIN_OVERRIDE");

  const [testEmail, setTestEmail] = useState(user?.email || "");
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());

  useEffect(() => {
    if (user?.email && !testEmail) setTestEmail(user.email);
  }, [user?.email, testEmail]);

  const {
    data: emailStatus,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["notifications", "emailStatus"],
    queryFn: notificationsApi.getEmailStatus,
  });

  const sendDiagnostic = async () => {
    if (!testEmail.trim()) return;
    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await notificationsApi.sendTestEmail(testEmail.trim());
      setTestResult({
        ok: true,
        message: res.message || `Test email dispatched to ${testEmail.trim()}`,
      });
      refetch();
    } catch (err: any) {
      setTestResult({
        ok: false,
        message: err?.message || "Failed to send diagnostic email.",
      });
    } finally {
      setSendingTest(false);
    }
  };

  const saveApiUrl = async () => {
    await setApiOverrideUrl(apiUrl.trim() || null);
    setRuntimeApiBaseUrl(apiUrl.trim() || null);
    showToast(`Saved API endpoint: ${getApiBaseUrl()}`, "success");
    refetch();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Email Delivery Diagnostics */}
      <Card>
        <CardHeader
          title="Email & Notification Delivery"
          subtitle="Backend transactional email status"
          icon={<Mail size={18} color={COLORS.brand} />}
          action={
            <Button
              variant="secondary"
              compact
              loading={isLoading}
              onPress={() => refetch()}
              icon={<RefreshCw size={13} color={COLORS.brand} />}
            >
              Refresh
            </Button>
          }
        />
        <View style={styles.cardBody}>
          <View style={styles.kvRow}>
            <Text style={styles.kLabel}>Status</Text>
            {emailStatus?.configured ? (
              emailStatus.isCloudSafe ? (
                <Badge tone="success">
                  <ShieldCheck size={12} color={COLORS.successText} />
                  <Text style={styles.badgeTxt}>Ready (Cloud-Safe)</Text>
                </Badge>
              ) : (
                <Badge tone="warning">
                  <ShieldAlert size={12} color={COLORS.warningText} />
                  <Text style={styles.badgeTxt}>SMTP</Text>
                </Badge>
              )
            ) : (
              <Badge tone="neutral">Not Configured</Badge>
            )}
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kLabel}>Provider</Text>
            <Text style={styles.kVal}>{emailStatus?.providerName || "—"}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kLabel}>Sender</Text>
            <Text style={styles.kMono}>{emailStatus?.senderEmail || "—"}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kLabel}>Web Portal URL</Text>
            <Text style={styles.kMono}>{emailStatus?.appUrl || "—"}</Text>
          </View>

          {canEdit ? (
            <View style={styles.testBlock}>
              <Field label="Diagnostic Test Recipient">
                <Input
                  value={testEmail}
                  onChangeText={setTestEmail}
                  placeholder="name@ahununulogistics.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </Field>
              <Button
                variant="primary"
                compact
                loading={sendingTest}
                onPress={sendDiagnostic}
                icon={<Send size={14} color={COLORS.white} />}
              >
                Send Test Email
              </Button>
              {testResult ? (
                <View
                  style={[
                    styles.resultBox,
                    testResult.ok ? styles.okBox : styles.errBox,
                  ]}
                >
                  {testResult.ok ? (
                    <CheckCircle2 size={16} color={COLORS.success} />
                  ) : (
                    <AlertCircle size={16} color={COLORS.danger} />
                  )}
                  <Text
                    style={[
                      styles.resultText,
                      { color: testResult.ok ? COLORS.successText : COLORS.dangerText },
                    ]}
                  >
                    {testResult.message}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Card>

      {/* Mobile Server Endpoint Config */}
      <Card>
        <CardHeader
          title="Mobile API Connection"
          subtitle="Current backend base URL used by this device"
          icon={<Server size={18} color={COLORS.brand} />}
        />
        <View style={styles.cardBody}>
          <Field
            label="Backend Base URL"
            hint="Default Android Emulator: http://10.0.2.2:4010/api"
          >
            <Input
              value={apiUrl}
              onChangeText={setApiUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Field>
          <View style={styles.btnRow}>
            <Button
              variant="secondary"
              compact
              onPress={() => {
                setApiUrl("");
                setApiOverrideUrl(null);
                setRuntimeApiBaseUrl(null);
                showToast(`Reset to ${getApiBaseUrl()}`, "info");
              }}
            >
              Reset Default
            </Button>
            <Button variant="primary" compact onPress={saveApiUrl}>
              Save Endpoint
            </Button>
          </View>
        </View>
      </Card>

      {/* Brand System Reference */}
      <Card>
        <CardHeader title="Ahununu Brand Palette" subtitle="Design system tokens" />
        <View style={styles.swatchGrid}>
          {[
            { name: "Primary Brand", hex: COLORS.brand },
            { name: "Accent Green", hex: COLORS.accent },
            { name: "Success", hex: COLORS.success },
            { name: "Danger", hex: COLORS.danger },
          ].map((c) => (
            <View key={c.name} style={styles.swatchCard}>
              <View style={[styles.swatchBar, { backgroundColor: c.hex }]} />
              <Text style={styles.swatchName}>{c.name}</Text>
              <Text style={styles.swatchHex}>{c.hex}</Text>
            </View>
          ))}
        </View>
      </Card>
    </ScrollView>
  );
}

export default function SettingsScreen() {
  return (
    <PermissionGate permission="settings:view" resourceName="System Settings">
      <SettingsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 36 },
  cardBody: { padding: SPACING.lg, gap: SPACING.md },
  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  kLabel: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkMuted },
  kVal: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.ink },
  kMono: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkSecondary, flexShrink: 1 },
  badgeTxt: { fontFamily: FONTS.medium, fontSize: 11 },
  testBlock: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
    paddingTop: SPACING.md,
    gap: SPACING.sm,
  },
  resultBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  okBox: { backgroundColor: COLORS.successBg, borderColor: COLORS.successBorder },
  errBox: { backgroundColor: COLORS.dangerBg, borderColor: COLORS.dangerBorder },
  resultText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5 },
  btnRow: { flexDirection: "row", justifyContent: "flex-end", gap: SPACING.sm },
  swatchGrid: { flexDirection: "row", flexWrap: "wrap", padding: SPACING.md, gap: SPACING.sm },
  swatchCard: {
    width: "48%",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  swatchBar: { height: 22, borderRadius: RADII.sm, marginBottom: 4 },
  swatchName: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.ink },
  swatchHex: { fontFamily: FONTS.mono, fontSize: 11.5, color: COLORS.inkMuted },
});
