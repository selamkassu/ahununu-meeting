import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import {
  AlertCircle,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Signature,
  Square,
  UserCheck,
} from "lucide-react-native";
import { meetingsApi } from "../../api/meetings.api";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { getActionItemAssignees, type MeetingDetail } from "../../types";
import { formatFullDate } from "../../utils/formatters";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { CodeChip } from "../ui/CodeChip";
import { ModalSheet } from "../ui/ModalSheet";
import { ProgressBar } from "../ui/ProgressBar";
import { RichTextViewer } from "./RichTextViewer";
import { SignaturePad, type SignaturePadHandle } from "./SignaturePad";

export function ParticipantSigningModal({
  open,
  onClose,
  meeting,
  onSignSuccess,
}: {
  open: boolean;
  onClose: () => void;
  meeting: MeetingDetail;
  onSignSuccess: (updated: MeetingDetail) => void;
}) {
  const { user } = useAuth();
  const sigRef = useRef<SignaturePadHandle>(null);

  const [agreed, setAgreed] = useState(false);
  const [sigValid, setSigValid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showReview, setShowReview] = useState(true);
  const [mySigUrl, setMySigUrl] = useState<string | null>(null);

  const alreadySigned = meeting.participantSignatures?.some(
    (s) => s.userId === user?.id
  );
  const mySignature = meeting.participantSignatures?.find(
    (s) => s.userId === user?.id
  );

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

  const totalSigners = requiredSigners.length;
  const signedCount = meeting.participantSignatures?.length ?? 0;
  const progressPct =
    totalSigners > 0 ? Math.round((signedCount / totalSigners) * 100) : 0;

  const summaryMinute = meeting.minutes?.find(
    (m) => m.type === "SUMMARY" || (!m.type && !m.attendeeId)
  );

  useEffect(() => {
    if (open) {
      setAgreed(false);
      setError(null);
      setSubmitting(false);
      setSigValid(false);
      if (user?.id) {
        meetingsApi
          .getSignatures(meeting.id)
          .then((sigs) => {
            const mine = sigs.find((s) => s.userId === user.id);
            setMySigUrl(mine?.signatureDataUrl ?? null);
          })
          .catch(() => {});
      }
    }
  }, [open, user?.id, meeting.id]);

  const handleSubmit = async () => {
    setError(null);
    if (!sigRef.current?.isValid()) {
      setError("Please draw or type your signature before submitting.");
      return;
    }
    if (!agreed) {
      setError("Please confirm the participant attestation before signing.");
      return;
    }

    setSubmitting(true);
    try {
      const dataUrl = await sigRef.current.captureDataUrl();
      const updated = await meetingsApi.participantSign(meeting.id, dataUrl);
      onSignSuccess(updated);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to submit signature.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={submitting ? () => {} : onClose}
      disableBackdropDismiss={submitting}
      title="Review & Affix Signature"
      subtitle={meeting.title}
      footer={
        alreadySigned ? (
          <Button variant="secondary" fullWidth onPress={onClose}>
            Close
          </Button>
        ) : (
          <View style={styles.footerRow}>
            <Button
              variant="secondary"
              onPress={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              disabled={!agreed || !sigValid}
              onPress={handleSubmit}
              icon={<Signature size={15} color={COLORS.white} />}
            >
              Affix Signature
            </Button>
          </View>
        )
      }
    >
      {/* Meeting Banner */}
      <View style={styles.banner}>
        <View style={styles.bannerTop}>
          <CodeChip>{meeting.code}</CodeChip>
          <Text style={styles.bannerDept}>{meeting.department?.name}</Text>
        </View>
        <Text style={styles.bannerTitle}>{meeting.title}</Text>
        <View style={styles.bannerMeta}>
          <CalendarDays size={13} color={COLORS.brand} />
          <Text style={styles.bannerMetaText}>
            {formatFullDate(meeting.date)} · {meeting.startTime} – {meeting.endTime}
          </Text>
        </View>
      </View>

      {/* Signatures Roster Progress */}
      <View style={styles.rosterCard}>
        <View style={styles.rosterTop}>
          <View style={styles.rosterLabelRow}>
            <UserCheck size={14} color={COLORS.brand} />
            <Text style={styles.rosterTitle}>Signatures Collected</Text>
          </View>
          <Text
            style={[
              styles.rosterCount,
              {
                color:
                  signedCount >= totalSigners ? COLORS.success : COLORS.warning,
              },
            ]}
          >
            {signedCount}/{totalSigners} ({progressPct}%)
          </Text>
        </View>
        <ProgressBar
          percent={progressPct}
          tone={signedCount >= totalSigners ? "success" : "brand"}
        />
        <View style={styles.signerPills}>
          {requiredSigners.map((p) => {
            const signed = meeting.participantSignatures?.some(
              (s) => s.userId === p.user.id
            );
            const isMe = p.user.id === user?.id;
            return (
              <View
                key={p.user.id}
                style={[
                  styles.signerPill,
                  signed
                    ? styles.signerPillDone
                    : isMe
                      ? styles.signerPillMe
                      : styles.signerPillWait,
                ]}
              >
                <Avatar
                  name={p.user.name}
                  color={p.user.avatarColor}
                  size="xs"
                />
                <Text style={styles.signerPillName} numberOfLines={1}>
                  {p.user.name}
                  {isMe ? " (You)" : ""}
                </Text>
                {signed ? (
                  <Signature size={12} color={COLORS.success} />
                ) : (
                  <Clock size={12} color={COLORS.warning} />
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* Collapsible Proceedings Review */}
      <View style={styles.reviewCard}>
        <Pressable
          onPress={() => setShowReview((v) => !v)}
          style={styles.reviewHeader}
        >
          <FileText size={15} color={COLORS.brand} />
          <Text style={styles.reviewTitle}>
            Review Minutes, Decisions & Actions
          </Text>
          {showReview ? (
            <ChevronUp size={16} color={COLORS.inkMuted} />
          ) : (
            <ChevronDown size={16} color={COLORS.inkMuted} />
          )}
        </Pressable>

        {showReview ? (
          <View style={styles.reviewBody}>
            <Text style={styles.sectionCap}>Meeting Summary</Text>
            {summaryMinute?.content ? (
              <View style={styles.summaryBox}>
                <RichTextViewer content={summaryMinute.content} />
              </View>
            ) : (
              <Text style={styles.mutedItalic}>
                No summary recorded for this meeting.
              </Text>
            )}

            {meeting.decisions && meeting.decisions.length > 0 ? (
              <View style={styles.subBlock}>
                <Text style={styles.sectionCap}>
                  Agreed Decisions ({meeting.decisions.length})
                </Text>
                {meeting.decisions.map((d) => (
                  <View key={d.id} style={styles.miniItem}>
                    <Text style={styles.miniTitle}>{d.title}</Text>
                    {d.description ? (
                      <Text style={styles.miniSub}>{d.description}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {meeting.actionItems && meeting.actionItems.length > 0 ? (
              <View style={styles.subBlock}>
                <Text style={styles.sectionCap}>
                  Assigned Action Items ({meeting.actionItems.length})
                </Text>
                {meeting.actionItems.map((a) => (
                  <View key={a.id} style={styles.miniItem}>
                    <Text style={styles.miniTitle}>{a.title}</Text>
                    <Text style={styles.miniSub}>
                      {getActionItemAssignees(a)
                        .map((u) => u.name)
                        .join(", ") || "Unassigned"}{" "}
                      · {a.status}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {alreadySigned && mySignature ? (
        <View style={styles.alreadyBox}>
          <Text style={styles.alreadyTitle}>
            You Have Already Signed These Minutes
          </Text>
          <Text style={styles.alreadySub}>
            Verified on {new Date(mySignature.signedAt).toLocaleString()}
          </Text>
          {mySigUrl ? (
            <View style={styles.sigPreviewBox}>
              <Image
                source={{ uri: mySigUrl }}
                style={styles.sigImage}
                resizeMode="contain"
              />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.signArea}>
          <SignaturePad
            ref={sigRef}
            defaultName={user?.name || ""}
            onChangeValid={setSigValid}
          />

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
              <Text style={styles.attestTitle}>
                Participant Review Attestation & Consent
              </Text>
              <Text style={styles.attestBody}>
                I confirm that I participated in this meeting, reviewed the recorded proceedings, and affix my digital signature to verify accuracy.
              </Text>
            </View>
          </Pressable>

          {error ? (
            <View style={styles.errorBox}>
              <AlertCircle size={15} color={COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
        </View>
      )}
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
  bannerDept: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.brandDark },
  bannerTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  bannerMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  bannerMetaText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkBody },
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
  rosterLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rosterTitle: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.inkSecondary },
  rosterCount: { fontFamily: FONTS.monoBold, fontSize: 12 },
  signerPills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  signerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: "48%",
  },
  signerPillDone: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  signerPillMe: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  signerPillWait: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  signerPillName: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: COLORS.ink,
    flexShrink: 1,
  },
  reviewCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    overflow: "hidden",
  },
  reviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: SPACING.md,
    backgroundColor: COLORS.canvas,
  },
  reviewTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.inkSecondary,
  },
  reviewBody: {
    padding: SPACING.md,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  sectionCap: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  summaryBox: {
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  mutedItalic: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkSubtle,
    fontStyle: "italic",
  },
  subBlock: { gap: 6 },
  miniItem: {
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    gap: 2,
  },
  miniTitle: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.ink },
  miniSub: { fontFamily: FONTS.regular, fontSize: 11.5, color: COLORS.inkMuted },
  alreadyBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    alignItems: "center",
    gap: 8,
  },
  alreadyTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.successText },
  alreadySub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.successText },
  sigPreviewBox: {
    width: "100%",
    height: 90,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    padding: 8,
  },
  sigImage: { width: "100%", height: "100%" },
  signArea: { gap: SPACING.md },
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
  attestBody: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
    lineHeight: 17,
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
  footerRow: { flexDirection: "row", justifyContent: "flex-end", gap: SPACING.sm },
});
