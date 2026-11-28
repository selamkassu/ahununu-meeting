import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import {
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  ShieldAlert,
  ShieldCheck,
  Signature,
  Square,
} from "lucide-react-native";
import { meetingsApi } from "../../api/meetings.api";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { MeetingDetail } from "../../types";
import { stripHtml } from "../../utils/formatters";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { CodeChip } from "../ui/CodeChip";
import { Input } from "../ui/FormInput";
import { ModalSheet } from "../ui/ModalSheet";
import { ProgressBar } from "../ui/ProgressBar";
import { SignaturePad, type SignaturePadHandle } from "./SignaturePad";

export function MeetingApprovalModal({
  open,
  onClose,
  meeting,
  onApproveSuccess,
}: {
  open: boolean;
  onClose: () => void;
  meeting: MeetingDetail;
  onApproveSuccess: (updated: MeetingDetail) => void;
}) {
  const { user, hasPermission } = useAuth();
  const isAuthorizedApprover =
    hasPermission("meetings:approve") || hasPermission("ADMIN_OVERRIDE");
  const sigRef = useRef<SignaturePadHandle>(null);

  const [sigValid, setSigValid] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [forceSubmit, setForceSubmit] = useState(false);
  const [forceReason, setForceReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sigImages, setSigImages] = useState<Record<string, string>>({});

  const requiredSigners = useMemo(() => {
    const list = (meeting.participants || []).map((p) => ({
      user: p.user,
      roleLabel: "Participant",
    }));
    if (
      meeting.organizer &&
      !list.some((p) => p.user.id === meeting.organizer.id)
    ) {
      list.unshift({
        user: meeting.organizer,
        roleLabel: "Organizer / Admin",
      });
    }
    return list;
  }, [meeting.participants, meeting.organizer]);

  const signedIds = useMemo(
    () => new Set((meeting.participantSignatures || []).map((s) => s.userId)),
    [meeting.participantSignatures]
  );

  const pendingSigners = useMemo(
    () =>
      requiredSigners.filter(
        (s) => !signedIds.has(s.user.id) && s.user.id !== user?.id
      ),
    [requiredSigners, signedIds, user?.id]
  );

  const allSigned = pendingSigners.length === 0;
  const signedCount = requiredSigners.filter((s) =>
    signedIds.has(s.user.id)
  ).length;
  const progressPct =
    requiredSigners.length > 0
      ? Math.round((signedCount / requiredSigners.length) * 100)
      : 100;

  const hasPrereqs = useMemo(() => {
    const hasSummary = (meeting.minutes || []).some(
      (m) => stripHtml(m.content).length > 0
    );
    return (
      hasSummary ||
      (meeting.decisions || []).length > 0 ||
      (meeting.actionItems || []).length > 0
    );
  }, [meeting.minutes, meeting.decisions, meeting.actionItems]);

  useEffect(() => {
    if (open) {
      setAgreed(false);
      setForceSubmit(false);
      setForceReason("");
      setError(null);
      setSigValid(false);
      setSubmitting(false);

      meetingsApi
        .getSignatures(meeting.id)
        .then((sigs) => {
          const map: Record<string, string> = {};
          sigs.forEach((s) => {
            if (s.userId && s.signatureDataUrl) map[s.userId] = s.signatureDataUrl;
          });
          setSigImages(map);
        })
        .catch(() => {});
    }
  }, [open, meeting.id]);

  const handleSubmit = async () => {
    setError(null);
    if (!isAuthorizedApprover) {
      setError("You do not have permission to approve meetings.");
      return;
    }
    if (!hasPrereqs) {
      setError(
        "Complete at least one of Meeting Summary, Decisions, or Action Items before approving."
      );
      return;
    }
    if (!sigRef.current?.isValid()) {
      setError("Please draw or type your reviewer signature before approving.");
      return;
    }
    if (!agreed) {
      setError("Please confirm the reviewer attestation before approving.");
      return;
    }
    if (!allSigned && !forceSubmit) {
      setError("Toggle Force Submit to approve without all attendee signatures.");
      return;
    }
    if (!allSigned && forceSubmit && forceReason.trim().length < 5) {
      setError("Enter at least 5 characters explaining the administrative override.");
      return;
    }

    setSubmitting(true);
    try {
      const signature = await sigRef.current.captureDataUrl();
      const updated = await meetingsApi.approve(meeting.id, {
        signature,
        forceApprove: !allSigned && forceSubmit,
        forceReason: !allSigned && forceSubmit ? forceReason.trim() : undefined,
      });
      onApproveSuccess(updated);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to approve meeting.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={submitting ? () => {} : onClose}
      disableBackdropDismiss={submitting}
      title="Approve & Formalize Meeting"
      subtitle="Certify and lock roster, minutes, decisions & actions"
      footer={
        <View style={styles.footerRow}>
          <Button variant="secondary" onPress={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant={!allSigned && forceSubmit ? "warning" : "primary"}
            loading={submitting}
            disabled={
              !isAuthorizedApprover ||
              !hasPrereqs ||
              !agreed ||
              !sigValid ||
              (!allSigned && (!forceSubmit || forceReason.trim().length < 5))
            }
            onPress={handleSubmit}
            icon={
              !allSigned && forceSubmit ? (
                <ShieldAlert size={15} color={COLORS.white} />
              ) : (
                <ShieldCheck size={15} color={COLORS.white} />
              )
            }
          >
            {!allSigned && forceSubmit ? "Force Approve" : "Sign & Approve"}
          </Button>
        </View>
      }
    >
      {/* Header Banner */}
      <View style={styles.banner}>
        <View style={styles.bannerTop}>
          <CodeChip>{meeting.code}</CodeChip>
        </View>
        <Text style={styles.bannerTitle}>{meeting.title}</Text>
        <Text style={styles.bannerDesc}>
          Approving permanently certifies and locks this meeting record.
        </Text>
      </View>

      {/* Signer Roster */}
      <View style={styles.rosterCard}>
        <View style={styles.rosterTop}>
          <Text style={styles.rosterTitle}>Pre-Signatures Roster</Text>
          <Text
            style={[
              styles.rosterCount,
              { color: allSigned ? COLORS.success : COLORS.warning },
            ]}
          >
            {signedCount}/{requiredSigners.length} ({progressPct}%)
          </Text>
        </View>
        <ProgressBar
          percent={progressPct}
          tone={allSigned ? "success" : "brand"}
        />
        <View style={styles.rosterList}>
          {requiredSigners.map((p) => {
            const signed = signedIds.has(p.user.id);
            const sigImg = sigImages[p.user.id];
            return (
              <View key={p.user.id} style={styles.signerRow}>
                <Avatar name={p.user.name} color={p.user.avatarColor} size="sm" />
                <View style={styles.signerMeta}>
                  <Text style={styles.signerName} numberOfLines={1}>
                    {p.user.name}
                    {p.user.id === user?.id ? " (You)" : ""}
                  </Text>
                  <Text style={styles.signerRole} numberOfLines={1}>
                    {p.user.jobTitle || p.roleLabel}
                  </Text>
                </View>
                {signed ? (
                  <View style={styles.sigRight}>
                    {sigImg ? (
                      <Image
                        source={{ uri: sigImg }}
                        style={styles.miniSig}
                        resizeMode="contain"
                      />
                    ) : null}
                    <Signature size={15} color={COLORS.success} />
                  </View>
                ) : (
                  <Text style={styles.pendingLabel}>Pending</Text>
                )}
              </View>
            );
          })}
        </View>
      </View>

      <SignaturePad
        ref={sigRef}
        defaultName={user?.name || ""}
        onChangeValid={setSigValid}
        footerCaption="Digitally verified reviewer endorsement"
      />

      {/* Force Submit Override Card */}
      {!allSigned ? (
        <View style={styles.forceCard}>
          <View style={styles.forceTop}>
            <AlertTriangle size={17} color={COLORS.warning} />
            <Text style={styles.forceTitle}>
              {pendingSigners.length} Signature(s) Pending
            </Text>
          </View>
          <Pressable
            onPress={() => setForceSubmit((v) => !v)}
            style={styles.forceCheckRow}
          >
            {forceSubmit ? (
              <CheckSquare size={19} color={COLORS.warning} />
            ) : (
              <Square size={19} color={COLORS.warning} />
            )}
            <Text style={styles.forceCheckText}>
              Force submit and approve without remaining attendee signatures
            </Text>
          </Pressable>
          {forceSubmit ? (
            <Input
              value={forceReason}
              onChangeText={setForceReason}
              placeholder="Audit reason (min 5 characters)..."
              multiline
            />
          ) : null}
        </View>
      ) : null}

      {/* Attestation */}
      <Pressable
        onPress={() => setAgreed((v) => !v)}
        style={styles.attestRow}
      >
        {agreed ? (
          <CheckSquare size={20} color={COLORS.brand} />
        ) : (
          <Square size={20} color={COLORS.inkSubtle} />
        )}
        <View style={styles.attestTextCol}>
          <Text style={styles.attestTitle}>Reviewer Attestation & Final Lock</Text>
          <Text style={styles.attestBody}>
            I certify that I am an authorized reviewer and affix my digital signature to approve and lock this meeting.
          </Text>
        </View>
      </Pressable>

      {error ? (
        <View style={styles.errorBox}>
          <AlertCircle size={15} color={COLORS.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: "rgba(11, 122, 107, 0.22)",
    backgroundColor: COLORS.brandSoft,
    padding: SPACING.md,
    gap: 5,
  },
  bannerTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  bannerTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  bannerDesc: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkBody },
  rosterCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
    padding: SPACING.md,
    gap: 8,
  },
  rosterTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rosterTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.inkSecondary },
  rosterCount: { fontFamily: FONTS.monoBold, fontSize: 12 },
  rosterList: { gap: 6, marginTop: 4 },
  signerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
  },
  signerMeta: { flex: 1, minWidth: 0 },
  signerName: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.ink },
  signerRole: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.inkMuted },
  sigRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  miniSig: { width: 54, height: 24, borderRadius: 4, backgroundColor: COLORS.canvas },
  pendingLabel: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.warning },
  forceCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    backgroundColor: COLORS.warningBg,
    padding: SPACING.md,
    gap: 10,
  },
  forceTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  forceTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.warningText },
  forceCheckRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    padding: 10,
  },
  forceCheckText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.warningText,
  },
  attestRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  attestTextCol: { flex: 1, gap: 2 },
  attestTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.ink },
  attestBody: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted, lineHeight: 17 },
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
  footerRow: { flexDirection: "row", justifyContent: "flex-end", gap: SPACING.sm },
});
