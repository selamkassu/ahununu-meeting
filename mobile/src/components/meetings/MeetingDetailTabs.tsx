import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import {
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Gavel,
  Image as ImageIcon,
  ListChecks,
  Lock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Signature,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react-native";
import { actionItemsApi } from "../../api/actionItems.api";
import { adminApi } from "../../api/admin.api";
import { meetingsApi } from "../../api/meetings.api";
import { useAuth } from "../../context/AuthContext";
import {
  buildDocumentFormData,
  getDocumentViewUrl,
  pickUploadDocument,
  pickUploadImage,
  previewOrShareDocument,
  shareDownloadedDocument,
} from "../../lib/files";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import {
  getActionItemAssignees,
  type AgendaStatus,
  type DecisionStatus,
  type MeetingDetail,
  type Priority,
  type User,
} from "../../types";
import { formatFileSize, formatShortDate, stripHtml } from "../../utils/formatters";
import { exportMeetingMinutesExcel, exportMeetingMinutesPdf } from "../../utils/exportReport";
import {
  canRequestMeetingSignatures,
  getAttendancePermissions,
  isParticipantAttended,
} from "../../utils/permissions";
import { Avatar } from "../ui/Avatar";
import { PriorityBadge, StatusBadge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CodeChip } from "../ui/CodeChip";
import { useAlert } from "../ui/ConfirmDialog";
import { EmptyState } from "../ui/EmptyState";
import { Field, Input } from "../ui/FormInput";
import { ModalSheet } from "../ui/ModalSheet";
import { ProgressBar } from "../ui/ProgressBar";
import { SearchableUserSheet } from "../ui/SearchableUserSheet";
import { useToast } from "../ui/Toast";
import { RichTextEditor } from "./RichTextEditor";
import { RichTextEditorModal } from "./RichTextEditorModal";
import { RichTextViewer } from "./RichTextViewer";
import { isEditorHtmlEmpty, normalizeEditorHtml } from "./richTextShared";

export function AgendaTab({
  meeting,
  canManage,
  isLocked,
  onReload,
}: {
  meeting: MeetingDetail;
  canManage: boolean;
  isLocked: boolean;
  onReload: () => Promise<void>;
}) {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const canCreate = !isLocked && (canManage || hasPermission("agenda:create"));
  const canEdit = !isLocked && (canManage || hasPermission("agenda:edit"));

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [presenter, setPresenter] = useState("");
  const [durationMin, setDurationMin] = useState("15");
  const [saving, setSaving] = useState(false);

  const addItem = async () => {
    if (title.trim().length < 2) return;
    setSaving(true);
    try {
      await meetingsApi.createAgendaItem(meeting.id, {
        title: title.trim(),
        presenter: presenter.trim() || null,
        durationMin: Number(durationMin) || 15,
      });
      setTitle("");
      setPresenter("");
      setDurationMin("15");
      setModalOpen(false);
      await onReload();
      showToast("Agenda item added.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to add agenda item.", "error");
    } finally {
      setSaving(false);
    }
  };

  const cycleStatus = async (agendaId: string, next: AgendaStatus) => {
    try {
      await meetingsApi.updateAgendaItem(agendaId, { status: next });
      await onReload();
    } catch (err: any) {
      showToast(err?.message || "Failed to update agenda status.", "error");
    }
  };

  const remove = async (agendaId: string) => {
    const ok = await confirm({
      title: "Delete Agenda Item",
      message: "Remove this topic from the agenda?",
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await meetingsApi.deleteAgendaItem(agendaId);
      await onReload();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete agenda item.", "error");
    }
  };

  return (
    <View style={styles.tabBody}>
      {canCreate ? (
        <Button
          variant="primary"
          compact
          onPress={() => setModalOpen(true)}
          icon={<Plus size={15} color={COLORS.white} />}
        >
          Add Agenda Topic
        </Button>
      ) : null}

      {meeting.agendaItems.length === 0 ? (
        <Card>
          <EmptyState
            title="No agenda items yet"
            description="Topics added for this meeting will appear here."
          />
        </Card>
      ) : (
        meeting.agendaItems
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((item, idx) => (
            <Card key={item.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <View style={styles.rowGap}>
                  <View style={styles.orderBadge}>
                    <Text style={styles.orderText}>{idx + 1}</Text>
                  </View>
                  <StatusBadge status={item.status} />
                </View>
                <Text style={styles.durationText}>{item.durationMin} min</Text>
              </View>
              <Text style={styles.itemTitle}>{item.title}</Text>
              {item.presenter ? (
                <Text style={styles.itemSub}>Presenter: {item.presenter}</Text>
              ) : null}
              {canEdit ? (
                <View style={styles.actionChipRow}>
                  {(["PENDING", "DISCUSSED", "DEFERRED"] as AgendaStatus[]).map(
                    (st) => (
                      <Pressable
                        key={st}
                        onPress={() => cycleStatus(item.id, st)}
                        style={[
                          styles.miniChip,
                          item.status === st && styles.miniChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            item.status === st && styles.miniChipTextActive,
                          ]}
                        >
                          {st}
                        </Text>
                      </Pressable>
                    )
                  )}
                  <View style={styles.flex} />
                  <Pressable onPress={() => remove(item.id)} hitSlop={8}>
                    <Trash2 size={15} color={COLORS.danger} />
                  </Pressable>
                </View>
              ) : null}
            </Card>
          ))
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Agenda Topic"
        footer={
          <Button variant="primary" loading={saving} onPress={addItem}>
            Save Topic
          </Button>
        }
      >
        <Field label="Topic Title" required>
          <Input value={title} onChangeText={setTitle} placeholder="e.g. Budget Allocation" />
        </Field>
        <Field label="Presenter">
          <Input value={presenter} onChangeText={setPresenter} placeholder="Optional presenter" />
        </Field>
        <Field label="Duration (minutes)">
          <Input
            value={durationMin}
            onChangeText={setDurationMin}
            keyboardType="numeric"
          />
        </Field>
      </ModalSheet>
    </View>
  );
}

export interface MinutesTabProps {
  meeting: MeetingDetail;
  canManage: boolean;
  isLocked: boolean;
  onReload: () => Promise<void>;
  canRequestSignatures?: boolean;
  requestingSignatures?: boolean;
  onRequestSignatures?: () => void;
  hasContentForCompletion?: boolean;
  isEligibleSigner?: boolean;
  hasUserSigned?: boolean;
  signedCount?: number;
  requiredSignersCount?: number;
  onOpenSignModal?: () => void;
  canApprove?: boolean;
  onOpenApproveModal?: () => void;
}

interface MinutesSignatureBannerProps {
  meeting: MeetingDetail;
  isLocked: boolean;
  canRequestSignatures: boolean;
  requestingSignatures: boolean;
  onRequestSignatures: () => void;
  hasContentForCompletion: boolean;
  isEligibleSigner: boolean;
  hasUserSigned: boolean;
  signedCount: number;
  requiredSignersCount: number;
  onOpenSignModal?: () => void;
  canApprove: boolean;
  onOpenApproveModal?: () => void;
}

/**
 * Render workflow signature and approval controls directly inside the Minutes tab
 * so organizers and signers can act from ?tab=minutes as well as the header bar.
 */
function MinutesSignatureBanner({
  meeting,
  isLocked,
  canRequestSignatures,
  requestingSignatures,
  onRequestSignatures,
  hasContentForCompletion,
  isEligibleSigner,
  hasUserSigned,
  signedCount,
  requiredSignersCount,
  onOpenSignModal,
  canApprove,
  onOpenApproveModal,
}: MinutesSignatureBannerProps) {
  if (meeting.status === "PENDING_SIGNATURES") {
    return (
      <Card style={[styles.itemCard, styles.workflowPendingCard]}>
        <View style={styles.rowGap}>
          <Clock size={16} color={COLORS.warning} />
          <Text style={styles.workflowTitle}>Signature Collection in Progress</Text>
        </View>
        <Text style={styles.workflowSub}>
          {`${signedCount} of ${requiredSignersCount} participant signature(s) collected`}
        </Text>
        <ProgressBar
          percent={
            requiredSignersCount > 0
              ? Math.round((signedCount / requiredSignersCount) * 100)
              : 0
          }
          tone="brand"
        />
        <View style={styles.rowGapWrap}>
          {isEligibleSigner && !hasUserSigned && onOpenSignModal ? (
            <Button
              variant="primary"
              compact
              onPress={onOpenSignModal}
              icon={<Signature size={14} color={COLORS.white} />}
            >
              Affix Signature
            </Button>
          ) : null}
          {hasUserSigned && onOpenSignModal ? (
            <Button
              variant="secondary"
              compact
              onPress={onOpenSignModal}
              icon={<CheckCircle2 size={14} color={COLORS.success} />}
            >
              View My Signature
            </Button>
          ) : null}
          {canRequestSignatures ? (
            <Button
              variant="secondary"
              compact
              loading={requestingSignatures}
              onPress={onRequestSignatures}
              icon={<Signature size={14} color={COLORS.brand} />}
            >
              Resend Signatures
            </Button>
          ) : null}
          {canApprove && onOpenApproveModal ? (
            <Button
              variant="primary"
              compact
              onPress={onOpenApproveModal}
              icon={<ShieldCheck size={14} color={COLORS.white} />}
            >
              Approve Meeting
            </Button>
          ) : null}
        </View>
      </Card>
    );
  }

  if (meeting.status === "READY_FOR_APPROVAL") {
    return (
      <Card style={[styles.itemCard, styles.workflowReadyCard]}>
        <View style={styles.rowGap}>
          <CheckCircle2 size={16} color={COLORS.success} />
          <Text style={styles.workflowTitle}>All Required Signatures Collected</Text>
        </View>
        <Text style={styles.workflowSub}>
          All required participants have signed the minutes. Ready for final approval.
        </Text>
        <View style={styles.rowGapWrap}>
          {hasUserSigned && onOpenSignModal ? (
            <Button
              variant="secondary"
              compact
              onPress={onOpenSignModal}
              icon={<CheckCircle2 size={14} color={COLORS.success} />}
            >
              View My Signature
            </Button>
          ) : null}
          {canApprove && onOpenApproveModal ? (
            <Button
              variant="primary"
              compact
              onPress={onOpenApproveModal}
              icon={<ShieldCheck size={14} color={COLORS.white} />}
            >
              Approve Meeting
            </Button>
          ) : null}
        </View>
      </Card>
    );
  }

  if (
    ["SCHEDULED", "IN_PROGRESS", "COMPLETED"].includes(meeting.status) &&
    canRequestSignatures
  ) {
    return (
      <Card style={[styles.itemCard, styles.workflowRequestCard]}>
        <View style={styles.rowGap}>
          <Signature size={16} color={COLORS.brand} />
          <Text style={styles.workflowTitle}>Minutes & Digital Signatures</Text>
        </View>
        <Text style={styles.workflowSub}>
          {hasContentForCompletion
            ? meeting.status === "COMPLETED"
              ? "Meeting ended. Send the recorded minutes to attended participants for digital signature."
              : "Send the recorded minutes and decisions to participants for digital signature."
            : isLocked
              ? "No minutes or decisions were recorded before this meeting ended. Unlock the meeting to add a Meeting Summary, Decision, or Action Item before requesting signatures."
              : "Add a Meeting Summary, Decision, or Action Item below before requesting participant signatures."}
        </Text>
        <View style={styles.rowGapWrap}>
          <Button
            variant={hasContentForCompletion ? "primary" : "secondary"}
            compact
            disabled={!hasContentForCompletion}
            loading={requestingSignatures}
            onPress={onRequestSignatures}
            icon={
              <Signature
                size={14}
                color={hasContentForCompletion ? COLORS.white : COLORS.inkMuted}
              />
            }
          >
            Request Signatures
          </Button>
        </View>
      </Card>
    );
  }

  return null;
}

export function MinutesTab({
  meeting,
  canManage,
  isLocked,
  onReload,
  canRequestSignatures,
  requestingSignatures,
  onRequestSignatures,
  hasContentForCompletion,
  isEligibleSigner,
  hasUserSigned,
  signedCount,
  requiredSignersCount,
  onOpenSignModal,
  canApprove,
  onOpenApproveModal,
}: MinutesTabProps) {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canRecord =
    !isLocked &&
    (canManage ||
      hasPermission("minutes:create") ||
      hasPermission("minutes:edit"));
  const canExport =
    hasPermission("reports:export") || hasPermission("ADMIN_OVERRIDE");

  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [savingSummary, setSavingSummary] = useState(false);
  const [localRequestingSignatures, setLocalRequestingSignatures] = useState(false);
  const [editorTarget, setEditorTarget] = useState<{
    kind: "summary" | "attendee";
    userId?: string;
    name?: string;
    initialHtml: string;
  } | null>(null);

  const summary = meeting.minutes.find(
    (m) => m.type === "SUMMARY" || (!m.type && !m.attendeeId)
  );
  const attendeeNotes = meeting.minutes.filter((m) => m.type === "ATTENDEE");
  const hasSummaryText = Boolean(summary?.content && !isEditorHtmlEmpty(summary.content));

  const computedHasContent = Boolean(
    hasSummaryText ||
      meeting.minutes.some((m) => Boolean(stripHtml(m.content))) ||
      meeting.decisions.length > 0 ||
      meeting.actionItems.length > 0
  );
  const effectiveHasContent = hasContentForCompletion ?? computedHasContent;
  const effectiveCanRequestSignatures =
    canRequestSignatures ??
    canRequestMeetingSignatures({
      meeting,
      user,
      hasPerm: hasPermission,
    });
  const signerIds = new Set(meeting.participants.map((p) => p.user.id));
  if (meeting.organizer?.id) signerIds.add(meeting.organizer.id);
  const effectiveRequiredCount = requiredSignersCount ?? signerIds.size;
  const participantSignatures = meeting.participantSignatures || [];
  const effectiveSignedCount =
    signedCount ??
    participantSignatures.filter((s) => Boolean(s.signedAt)).length;
  const effectiveHasUserSigned =
    hasUserSigned ??
    Boolean(
      user?.id &&
        participantSignatures.some(
          (s) => s.userId === user.id && Boolean(s.signedAt)
        )
    );
  const effectiveIsEligibleSigner =
    isEligibleSigner ??
    Boolean(
      user?.id &&
        (meeting.organizer?.id === user.id ||
          meeting.participants.some((p) => p.user.id === user.id) ||
          hasPermission("minutes:sign") ||
          hasPermission("ADMIN_OVERRIDE"))
    );
  const hasAdmin = hasPermission("ADMIN_OVERRIDE");
  const effectiveCanApprove =
    canApprove ??
    Boolean(
      (hasAdmin || hasPermission("meetings:approve")) &&
        (meeting.status === "READY_FOR_APPROVAL" ||
          (meeting.status === "PENDING_SIGNATURES" && hasAdmin))
    );
  const isBusyRequesting = Boolean(
    requestingSignatures || localRequestingSignatures
  );

  const handleTriggerRequestSignatures = async () => {
    if (onRequestSignatures) {
      onRequestSignatures();
      return;
    }
    if (localRequestingSignatures) return;
    setLocalRequestingSignatures(true);
    try {
      await meetingsApi.requestSignatures(meeting.id);
      await onReload();
      showToast("Signature requests sent to participants.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to send signature requests.", "error");
    } finally {
      setLocalRequestingSignatures(false);
    }
  };

  const openInlineSummaryEditor = (initialHtml: string) => {
    setSummaryDraft(initialHtml);
    setIsEditingSummary(true);
  };

  const handleSaveSummary = async () => {
    const normalized = normalizeEditorHtml(summaryDraft);
    if (savingSummary || isEditorHtmlEmpty(normalized)) return;
    setSavingSummary(true);
    try {
      await meetingsApi.upsertMinutesSummary(meeting.id, normalized);
      await onReload();
      setIsEditingSummary(false);
      showToast("Meeting summary saved.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to save meeting summary.", "error");
    } finally {
      setSavingSummary(false);
    }
  };

  const handleSaveEditor = async (html: string) => {
    if (!editorTarget) return;
    const normalized = normalizeEditorHtml(html);
    try {
      if (editorTarget.kind === "summary") {
        await meetingsApi.upsertMinutesSummary(meeting.id, normalized);
        setIsEditingSummary(false);
      } else if (editorTarget.userId) {
        await meetingsApi.upsertAttendeeMinutes(
          meeting.id,
          editorTarget.userId,
          normalized,
          editorTarget.name
        );
      }
      await onReload();
      showToast("Minutes saved.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to save minutes.", "error");
      throw err;
    }
  };

  return (
    <View style={styles.tabBody}>
      <MinutesSignatureBanner
        meeting={meeting}
        isLocked={isLocked}
        canRequestSignatures={effectiveCanRequestSignatures}
        requestingSignatures={isBusyRequesting}
        onRequestSignatures={handleTriggerRequestSignatures}
        hasContentForCompletion={effectiveHasContent}
        isEligibleSigner={effectiveIsEligibleSigner}
        hasUserSigned={effectiveHasUserSigned}
        signedCount={effectiveSignedCount}
        requiredSignersCount={effectiveRequiredCount}
        onOpenSignModal={onOpenSignModal}
        canApprove={effectiveCanApprove}
        onOpenApproveModal={onOpenApproveModal}
      />

      {canExport ? (
        <View style={styles.rowGap}>
          <Button
            variant="secondary"
            compact
            onPress={() => exportMeetingMinutesPdf(meeting).catch((e) => showToast(e.message, "error"))}
            icon={<FileText size={14} color={COLORS.brand} />}
          >
            Export PDF
          </Button>
          <Button
            variant="secondary"
            compact
            onPress={() => exportMeetingMinutesExcel(meeting).catch((e) => showToast(e.message, "error"))}
            icon={<Download size={14} color={COLORS.brand} />}
          >
            Export Excel
          </Button>
        </View>
      ) : null}

      {/* Summary Minutes Card */}
      <Card style={styles.itemCard}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <FileText size={16} color={COLORS.brand} />
            <Text style={styles.sectionHeading}>Meeting Summary</Text>
          </View>
          {canRecord && hasSummaryText && !isEditingSummary ? (
            <Button
              variant="secondary"
              compact
              onPress={() => openInlineSummaryEditor(summary?.content || "")}
              icon={<Pencil size={13} color={COLORS.brand} />}
            >
              Edit Summary
            </Button>
          ) : null}
        </View>

        {isEditingSummary ? (
          <View style={styles.summaryEditWrap}>
            <RichTextEditor
              value={summaryDraft}
              onChange={setSummaryDraft}
              placeholder="Write a general summary of the meeting..."
              minHeight={240}
              disabled={savingSummary}
              onExpandFullscreen={() =>
                setEditorTarget({
                  kind: "summary",
                  initialHtml: summaryDraft,
                })
              }
            />
            <Text style={styles.helperHint}>
              Use headings, bold, lists, quotes, links, tables, images, and attachments as needed.
            </Text>
            <View style={styles.summaryEditActions}>
              <Button
                variant="secondary"
                compact
                disabled={savingSummary}
                onPress={() => {
                  setIsEditingSummary(false);
                  setSummaryDraft(summary?.content || "");
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                compact
                loading={savingSummary}
                disabled={savingSummary || isEditorHtmlEmpty(summaryDraft)}
                onPress={handleSaveSummary}
                icon={<Save size={13} color={COLORS.white} />}
              >
                Save Meeting Summary
              </Button>
            </View>
          </View>
        ) : hasSummaryText && summary ? (
          <View style={styles.summaryViewWrap}>
            <View style={styles.summaryViewerBox}>
              <RichTextViewer content={summary.content} />
            </View>
            <Text style={styles.recordedMeta}>
              Last recorded by{" "}
              <Text style={styles.recordedAuthor}>
                {summary.recordedBy?.name || meeting.organizer?.name || "Organizer"}
              </Text>
              {" · "}
              {formatShortDate(summary.updatedAt || summary.createdAt)}
            </Text>
          </View>
        ) : (
          <View style={styles.summaryEmptyBox}>
            <FileText size={24} color={COLORS.inkSubtle} />
            <Text style={styles.summaryEmptyTitle}>No meeting summary recorded yet</Text>
            <Text style={styles.summaryEmptySub}>
              Capture the general overview and key discussion points so nothing gets lost.
            </Text>
            {canRecord ? (
              <Button
                variant="primary"
                compact
                onPress={() => openInlineSummaryEditor("")}
                icon={<Plus size={14} color={COLORS.white} />}
              >
                Write Meeting Summary
              </Button>
            ) : null}
          </View>
        )}
      </Card>

      {/* Per-Attendee Notes */}
      <Card style={styles.itemCard}>
        <Text style={styles.sectionHeading}>Attendee Contributions</Text>
        {meeting.participants.map((p) => {
          const note = attendeeNotes.find((m) => m.attendeeId === p.user.id);
          return (
            <View key={p.id} style={styles.attendeeNoteBox}>
              <View style={styles.rowBetween}>
                <View style={styles.rowGap}>
                  <Avatar name={p.user.name} color={p.user.avatarColor} size="xs" />
                  <Text style={styles.attendeeNoteName}>{p.user.name}</Text>
                </View>
                {canRecord ? (
                  <Pressable
                    onPress={() =>
                      setEditorTarget({
                        kind: "attendee",
                        userId: p.user.id,
                        name: p.user.name,
                        initialHtml: note?.content || "",
                      })
                    }
                  >
                    <Text style={styles.linkText}>
                      {note ? "Edit note" : "+ Add note"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {note?.content ? (
                <RichTextViewer content={note.content} minHeight={28} />
              ) : null}
            </View>
          );
        })}
      </Card>

      <RichTextEditorModal
        open={Boolean(editorTarget)}
        onClose={() => setEditorTarget(null)}
        title={
          editorTarget?.kind === "attendee"
            ? `Notes — ${editorTarget.name}`
            : "Edit Meeting Summary"
        }
        initialValue={editorTarget?.initialHtml || ""}
        onSave={handleSaveEditor}
      />
    </View>
  );
}

export function DecisionsTab({
  meeting,
  canManage,
  isLocked,
  onReload,
}: {
  meeting: MeetingDetail;
  canManage: boolean;
  isLocked: boolean;
  onReload: () => Promise<void>;
}) {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const canCreate = !isLocked && (canManage || hasPermission("decisions:create"));
  const canEdit = !isLocked && (canManage || hasPermission("decisions:edit"));

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const createDecision = async () => {
    if (title.trim().length < 3) return;
    setSaving(true);
    try {
      await meetingsApi.createDecision(meeting.id, {
        title: title.trim(),
        description: description.trim() || undefined,
      });
      setTitle("");
      setDescription("");
      setModalOpen(false);
      await onReload();
      showToast("Decision logged.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to log decision.", "error");
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (decisionId: string, status: DecisionStatus) => {
    try {
      await meetingsApi.updateDecision(decisionId, { status });
      await onReload();
    } catch (err: any) {
      showToast(err?.message || "Failed to update decision.", "error");
    }
  };

  const remove = async (decisionId: string) => {
    const ok = await confirm({
      title: "Delete Decision",
      message: "Remove this decision permanently?",
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await meetingsApi.deleteDecision(decisionId);
      await onReload();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete decision.", "error");
    }
  };

  return (
    <View style={styles.tabBody}>
      {canCreate ? (
        <Button
          variant="primary"
          compact
          onPress={() => setModalOpen(true)}
          icon={<Gavel size={15} color={COLORS.white} />}
        >
          Log Decision
        </Button>
      ) : null}

      {meeting.decisions.length === 0 ? (
        <Card>
          <EmptyState
            title="No decisions recorded"
            description="Key resolutions agreed during this meeting appear here."
          />
        </Card>
      ) : (
        meeting.decisions.map((d) => (
          <Card key={d.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <CodeChip>{d.code}</CodeChip>
              <StatusBadge status={d.status} />
            </View>
            <Text style={styles.itemTitle}>{d.title}</Text>
            {d.description ? (
              <Text style={styles.itemSub}>{d.description}</Text>
            ) : null}
            {canEdit ? (
              <View style={styles.actionChipRow}>
                {(["OPEN", "IMPLEMENTED", "REVERSED"] as DecisionStatus[]).map(
                  (st) => (
                    <Pressable
                      key={st}
                      onPress={() => setStatus(d.id, st)}
                      style={[
                        styles.miniChip,
                        d.status === st && styles.miniChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          d.status === st && styles.miniChipTextActive,
                        ]}
                      >
                        {st}
                      </Text>
                    </Pressable>
                  )
                )}
                <View style={styles.flex} />
                <Pressable onPress={() => remove(d.id)} hitSlop={8}>
                  <Trash2 size={15} color={COLORS.danger} />
                </Pressable>
              </View>
            ) : null}
          </Card>
        ))
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Decision"
        footer={
          <Button variant="primary" loading={saving} onPress={createDecision}>
            Save Decision
          </Button>
        }
      >
        <Field label="Decision Title" required>
          <Input value={title} onChangeText={setTitle} placeholder="e.g. Approve Fleet Expansion" />
        </Field>
        <Field label="Details">
          <Input
            value={description}
            onChangeText={setDescription}
            placeholder="Decision rationale and scope..."
            multiline
          />
        </Field>
      </ModalSheet>
    </View>
  );
}

export function ActionsTab({
  meeting,
  canManage,
  isLocked,
  onReload,
}: {
  meeting: MeetingDetail;
  canManage: boolean;
  isLocked: boolean;
  onReload: () => Promise<void>;
}) {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canCreate = !isLocked && (canManage || hasPermission("action_items:create"));

  const [modalOpen, setModalOpen] = useState(false);
  const [userPickerOpen, setUserPickerOpen] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [deadline, setDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [saving, setSaving] = useState(false);

  const openModal = () => {
    setModalOpen(true);
    if (users.length === 0) {
      adminApi.listUsers({ isActive: true }).then(setUsers).catch(() => {});
    }
  };

  const createAction = async () => {
    if (title.trim().length < 2 || assigneeIds.length === 0) {
      showToast("Enter a title and select at least one assignee.", "error");
      return;
    }
    setSaving(true);
    try {
      await actionItemsApi.create({
        meetingId: meeting.id,
        title: title.trim(),
        description: description.trim() || null,
        assigneeIds,
        departmentId: meeting.department?.id,
        priority,
        deadline,
      });
      setTitle("");
      setDescription("");
      setAssigneeIds([]);
      setModalOpen(false);
      await onReload();
      showToast("Action item assigned.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to create action item.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.tabBody}>
      {canCreate ? (
        <Button
          variant="primary"
          compact
          onPress={openModal}
          icon={<ListChecks size={15} color={COLORS.white} />}
        >
          Assign Action Item
        </Button>
      ) : null}

      {meeting.actionItems.length === 0 ? (
        <Card>
          <EmptyState
            title="No action items assigned"
            description="Tasks created from this meeting will appear here."
          />
        </Card>
      ) : (
        meeting.actionItems.map((a) => {
          const owners = getActionItemAssignees(a);
          return (
            <Pressable
              key={a.id}
              onPress={() => router.push(`/(app)/action-items/${a.id}` as any)}
            >
              <Card style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <CodeChip>{a.code}</CodeChip>
                  <View style={styles.rowGap}>
                    <PriorityBadge priority={a.priority} />
                    <StatusBadge status={a.status} />
                  </View>
                </View>
                <Text style={styles.itemTitle}>{a.title}</Text>
                <ProgressBar
                  percent={a.progressPercent}
                  tone={a.overdue && a.status !== "COMPLETED" ? "danger" : "brand"}
                />
                <View style={styles.rowBetween}>
                  <Text style={styles.itemSub}>
                    {owners.map((u) => u.name).join(", ") || "Unassigned"}
                  </Text>
                  <Text style={styles.itemSub}>
                    Due {formatShortDate(a.deadline)}
                  </Text>
                </View>
              </Card>
            </Pressable>
          );
        })
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Assign Action Item"
        footer={
          <Button variant="primary" loading={saving} onPress={createAction}>
            Create Action Item
          </Button>
        }
      >
        <Field label="Task Title" required>
          <Input value={title} onChangeText={setTitle} placeholder="Deliverable title" />
        </Field>
        <Field label="Description">
          <Input value={description} onChangeText={setDescription} placeholder="Details..." multiline />
        </Field>
        <Field label="Assignees" required>
          <Button variant="secondary" compact onPress={() => setUserPickerOpen(true)}>
            {assigneeIds.length > 0
              ? `${assigneeIds.length} Assignee(s) Selected`
              : "Select Assignees"}
          </Button>
        </Field>
        <Field label="Deadline (YYYY-MM-DD)" required>
          <Input value={deadline} onChangeText={setDeadline} placeholder="2026-12-01" />
        </Field>
        <Field label="Priority">
          <View style={styles.actionChipRow}>
            {(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as Priority[]).map((p) => (
              <Pressable
                key={p}
                onPress={() => setPriority(p)}
                style={[styles.miniChip, priority === p && styles.miniChipActive]}
              >
                <Text
                  style={[
                    styles.miniChipText,
                    priority === p && styles.miniChipTextActive,
                  ]}
                >
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>
        </Field>
      </ModalSheet>

      <SearchableUserSheet
        open={userPickerOpen}
        onClose={() => setUserPickerOpen(false)}
        users={users}
        mode="multi"
        selectedIds={assigneeIds}
        onConfirm={setAssigneeIds}
        title="Select Action Owners"
      />
    </View>
  );
}

/**
 * Two-state segmented attendance toggle shared across participant cards and finalize modal.
 */
function AttendanceToggle({
  attended,
  disabled = false,
  onSelect,
  compact = false,
}: {
  attended: boolean;
  disabled?: boolean;
  onSelect: (attended: boolean) => void;
  compact?: boolean;
}) {
  return (
    <View style={styles.attSegmentWrap}>
      <Pressable
        onPress={() => onSelect(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ selected: attended, disabled }}
        style={[
          styles.attSegmentBtn,
          compact && styles.attSegmentBtnCompact,
          attended && styles.attSegmentBtnAttended,
          disabled && styles.attSegmentDisabled,
        ]}
      >
        <CheckCircle2 size={12} color={attended ? COLORS.white : COLORS.inkMuted} />
        <Text
          style={[
            styles.attSegmentText,
            attended && styles.attSegmentTextActive,
          ]}
        >
          Attended
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onSelect(false)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ selected: !attended, disabled }}
        style={[
          styles.attSegmentBtn,
          compact && styles.attSegmentBtnCompact,
          !attended && styles.attSegmentBtnAbsent,
          disabled && styles.attSegmentDisabled,
        ]}
      >
        <XCircle size={12} color={!attended ? COLORS.white : COLORS.inkMuted} />
        <Text
          style={[
            styles.attSegmentText,
            !attended && styles.attSegmentTextActive,
          ]}
        >
          Absent
        </Text>
      </Pressable>
    </View>
  );
}

export function ParticipantsTab({
  meeting,
  canManage,
  isLocked: _isLocked,
  onReload,
  onMeetingUpdated,
  onStartMeeting,
}: {
  meeting: MeetingDetail;
  canManage: boolean;
  isLocked: boolean;
  onReload: () => Promise<void>;
  onMeetingUpdated?: (updated: MeetingDetail) => void;
  onStartMeeting?: () => Promise<void>;
}) {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [startingSession, setStartingSession] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [stagedAttendance, setStagedAttendance] = useState<
    Record<string, "ATTENDED" | "NOT ATTENDED">
  >({});
  const [isFinalizing, setIsFinalizing] = useState(false);

  const perms = getAttendancePermissions({
    meeting,
    user,
    hasPerm: hasPermission,
    canManageOverride: canManage,
  });

  const openAdd = () => {
    setAddOpen(true);
    if (allUsers.length === 0) {
      adminApi.listUsers({ isActive: true }).then(setAllUsers).catch(() => {});
    }
  };

  const addUsers = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      await meetingsApi.addParticipants(meeting.id, ids);
      await onReload();
      showToast("Participants added.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to add participants.", "error");
    }
  };

  const startSession = async () => {
    if (!perms.canStartSession || startingSession) return;
    setStartingSession(true);
    try {
      if (onStartMeeting) {
        await onStartMeeting();
        return;
      }
      const updated = await meetingsApi.update(meeting.id, { status: "IN_PROGRESS" });
      onMeetingUpdated?.({ ...meeting, ...updated });
      await onReload();
      showToast("Meeting session is now IN PROGRESS. Attendance tracking is open.", "success");
    } catch (err: any) {
      showToast(err?.message || "Could not start meeting.", "error");
    } finally {
      setStartingSession(false);
    }
  };

  const toggleAttendance = async (participantId: string, participated: boolean) => {
    if (!perms.canTakeAttendance || togglingId) return;
    const target = meeting.participants.find((p) => p.id === participantId);
    if (target && isParticipantAttended(target) === participated && target.participated === participated) {
      return;
    }

    setTogglingId(participantId);
    try {
      await meetingsApi.updateAttendance(meeting.id, participantId, participated);
      if (onMeetingUpdated) {
        onMeetingUpdated({
          ...meeting,
          participants: meeting.participants.map((p) =>
            p.id === participantId ? { ...p, participated } : p
          ),
        });
      } else {
        await onReload();
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to update attendance.", "error");
    } finally {
      setTogglingId(null);
    }
  };

  const openFinalizeModal = () => {
    if (!perms.canTakeAttendance || meeting.participants.length === 0) return;
    const initialMap: Record<string, "ATTENDED" | "NOT ATTENDED"> = {};
    for (const p of meeting.participants) {
      initialMap[p.id] = isParticipantAttended(p) ? "ATTENDED" : "NOT ATTENDED";
    }
    setStagedAttendance(initialMap);
    setFinalizeModalOpen(true);
  };

  const setAllStaged = (status: "ATTENDED" | "NOT ATTENDED") => {
    const updated: Record<string, "ATTENDED" | "NOT ATTENDED"> = {};
    for (const p of meeting.participants) {
      updated[p.id] = status;
    }
    setStagedAttendance(updated);
  };

  const handleConfirmFinalize = async () => {
    if (!perms.canTakeAttendance || isFinalizing) return;
    setIsFinalizing(true);
    try {
      const records = meeting.participants.map((p) => ({
        participantId: p.id,
        status:
          stagedAttendance[p.id] ||
          (isParticipantAttended(p) ? ("ATTENDED" as const) : ("NOT ATTENDED" as const)),
      }));
      const updated = await meetingsApi.finalizeAttendance(meeting.id, records);
      setFinalizeModalOpen(false);
      if (onMeetingUpdated) {
        onMeetingUpdated({ ...meeting, ...updated });
      } else {
        await onReload();
      }
      showToast("Attendance finalized.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to finalize attendance.", "error");
    } finally {
      setIsFinalizing(false);
    }
  };

  const reopen = async () => {
    if (!perms.canReopenAttendance || reopening) return;
    setReopening(true);
    try {
      const updated = await meetingsApi.reopenAttendance(meeting.id);
      if (onMeetingUpdated) {
        onMeetingUpdated({ ...meeting, ...updated });
      } else {
        await onReload();
      }
      showToast("Attendance reopened. You can now update attendee records.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to reopen attendance.", "error");
    } finally {
      setReopening(false);
    }
  };

  const totalCount = meeting.participants.length;
  const attendedCount = meeting.participants.filter((p) => isParticipantAttended(p)).length;
  const attendancePct = totalCount > 0 ? Math.round((attendedCount / totalCount) * 100) : 0;

  const modalAttendedCount = meeting.participants.filter(
    (p) => stagedAttendance[p.id] === "ATTENDED"
  ).length;
  const modalPct = totalCount > 0 ? Math.round((modalAttendedCount / totalCount) * 100) : 0;

  const existingIds = new Set(meeting.participants.map((p) => p.user.id));

  const lockNotice =
    perms.lockReason === "NOT_STARTED"
      ? {
          tone: "warning" as const,
          title: "Attendance is not yet open",
          detail:
            "Attendance cannot be recorded before the meeting has started. Start the meeting session to begin marking attendance.",
        }
      : perms.lockReason === "ENDED_LOCKED"
        ? {
            tone: "locked" as const,
            title: "Attendance is read-only",
            detail:
              "Attendance cannot be modified once the meeting is approved or completed.",
          }
        : perms.lockReason === "CANCELLED"
          ? {
              tone: "locked" as const,
              title: "Attendance unavailable",
              detail: `Attendance cannot be recorded while the meeting is ${meeting.status.toLowerCase()}.`,
            }
          : perms.lockReason === "LOCKED_PHASE"
            ? {
                tone: "locked" as const,
                title: "Attendance is locked",
                detail:
                  "This meeting is awaiting signatures or approval. Only an administrator can unlock or adjust attendance.",
              }
            : null;

  return (
    <View style={styles.tabBody}>
      <Card style={styles.itemCard}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <Users size={15} color={COLORS.brand} />
            <Text style={styles.sectionHeading}>Attendance Summary</Text>
          </View>
          <Text style={styles.durationText}>
            {attendedCount}/{totalCount} present ({attendancePct}%)
          </Text>
        </View>
        <ProgressBar
          percent={attendancePct}
          tone={meeting.attendanceFinalized ? "success" : "brand"}
        />
      </Card>

      {perms.canManageRoster || perms.canStartSession || perms.canTakeAttendance ? (
        <View style={styles.rowGap}>
          {perms.canManageRoster ? (
            <Button
              variant="primary"
              compact
              onPress={openAdd}
              icon={<UserPlus size={14} color={COLORS.white} />}
            >
              Invite
            </Button>
          ) : null}
          {perms.canStartSession ? (
            <Button
              variant="primary"
              compact
              loading={startingSession}
              onPress={startSession}
              icon={<Play size={14} color={COLORS.white} />}
            >
              Start Meeting
            </Button>
          ) : null}
          {perms.canTakeAttendance ? (
            meeting.attendanceFinalized ? (
              <>
                <Button
                  variant="secondary"
                  compact
                  disabled={totalCount === 0}
                  onPress={openFinalizeModal}
                  icon={<Pencil size={14} color={COLORS.brand} />}
                >
                  Edit Roster
                </Button>
                {perms.canReopenAttendance ? (
                  <Button
                    variant="secondary"
                    compact
                    loading={reopening}
                    onPress={reopen}
                    icon={<RotateCcw size={14} color={COLORS.brand} />}
                  >
                    Reopen
                  </Button>
                ) : null}
              </>
            ) : (
              <Button
                variant="secondary"
                compact
                disabled={totalCount === 0}
                onPress={openFinalizeModal}
                icon={<UserCheck size={14} color={COLORS.brand} />}
              >
                Finalize Roster
              </Button>
            )
          ) : null}
        </View>
      ) : null}

      {lockNotice ? (
        <View
          style={[
            styles.finalizedBanner,
            lockNotice.tone === "warning" ? styles.warningBanner : styles.lockedBanner,
          ]}
        >
          {lockNotice.tone === "warning" ? (
            <Clock size={15} color={COLORS.warning} />
          ) : (
            <Lock size={15} color={COLORS.inkMuted} />
          )}
          <View style={styles.flex}>
            <Text
              style={[
                styles.finalizedText,
                lockNotice.tone === "warning" ? styles.warningTitle : styles.lockedTitle,
              ]}
            >
              {lockNotice.title}
            </Text>
            <Text
              style={[
                styles.bannerSub,
                lockNotice.tone === "warning" ? styles.warningSub : styles.lockedSub,
              ]}
            >
              {lockNotice.detail}
            </Text>
          </View>
        </View>
      ) : meeting.attendanceFinalized ? (
        <View style={styles.finalizedBanner}>
          <Lock size={15} color={COLORS.brandDark} />
          <View style={styles.flex}>
            <Text style={styles.finalizedText}>Attendance is finalized</Text>
            {perms.canTakeAttendance ? (
              <Text style={styles.finalizedSub}>
                {perms.canReopenAttendance
                  ? "Use Edit Roster, participant toggles, or Reopen to adjust records."
                  : "Admin override active — use Edit Roster or participant toggles to adjust records."}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {totalCount === 0 ? (
        <Card>
          <EmptyState
            title="No participants invited yet"
            description="Invite meeting participants to track invitations, attendance, and signatures."
          />
        </Card>
      ) : (
        meeting.participants.map((p) => {
          const signed = meeting.participantSignatures?.some(
            (s) => s.userId === p.user.id
          );
          const attended = isParticipantAttended(p);
          const isToggling = togglingId === p.id;
          return (
            <Card key={p.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <View style={styles.participantIdentity}>
                  <Avatar
                    name={p.user.name}
                    color={p.user.avatarColor}
                    url={p.user.avatarUrl}
                    size="sm"
                  />
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {p.user.name}
                    </Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      {p.user.jobTitle || p.user.department?.name || "Participant"}
                    </Text>
                  </View>
                </View>
                <StatusBadge status={p.status} />
              </View>

              {p.rejectionReason ? (
                <Text style={styles.declineNote}>
                  Decline reason: {p.rejectionReason}
                </Text>
              ) : null}

              <View style={styles.participantFooter}>
                <Text style={styles.itemSub}>
                  {signed ? "Signed minutes" : "Signature pending"}
                </Text>
                {perms.canTakeAttendance ? (
                  <AttendanceToggle
                    attended={attended}
                    disabled={isToggling}
                    onSelect={(next) => toggleAttendance(p.id, next)}
                  />
                ) : (
                  <View
                    style={[
                      styles.readOnlyAttPill,
                      attended ? styles.readOnlyAttPillPresent : styles.readOnlyAttPillAbsent,
                    ]}
                  >
                    <Text
                      style={[
                        styles.readOnlyAttText,
                        attended ? styles.readOnlyAttTextPresent : styles.readOnlyAttTextAbsent,
                      ]}
                    >
                      {attended
                        ? "Attended"
                        : meeting.attendanceFinalized
                          ? "Absent"
                          : "Not marked attended"}
                    </Text>
                  </View>
                )}
              </View>
            </Card>
          );
        })
      )}

      <SearchableUserSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        users={allUsers.filter((u) => !existingIds.has(u.id))}
        mode="multi"
        selectedIds={[]}
        onConfirm={addUsers}
        title="Add Meeting Participants"
      />

      <ModalSheet
        open={finalizeModalOpen}
        onClose={() => {
          if (!isFinalizing) setFinalizeModalOpen(false);
        }}
        title={meeting.attendanceFinalized ? "Edit Attendance Roster" : "Finalize Attendance Roster"}
        subtitle="Confirm participant attendance and record official presence."
        disableBackdropDismiss={isFinalizing}
        footer={
          <View style={styles.modalFooterRow}>
            <Button
              variant="secondary"
              compact
              disabled={isFinalizing}
              onPress={() => setFinalizeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              compact
              loading={isFinalizing}
              onPress={handleConfirmFinalize}
              icon={<CheckCircle2 size={14} color={COLORS.white} />}
            >
              {meeting.attendanceFinalized ? "Save Attendance" : "Confirm & Finalize"}
            </Button>
          </View>
        }
      >
        <View style={styles.modalInfoBox}>
          <CheckCircle2 size={16} color={COLORS.brand} />
          <Text style={styles.modalInfoText}>
            Review each participant below. Finalizing marks official attendance records for this session.
          </Text>
        </View>

        <View style={styles.rowBetween}>
          <Text style={styles.modalRosterLabel}>Roster ({totalCount})</Text>
          <View style={styles.rowGap}>
            <Pressable onPress={() => setAllStaged("ATTENDED")} disabled={isFinalizing}>
              <Text style={styles.linkText}>Mark all Attended</Text>
            </Pressable>
            <Text style={styles.dotSep}>·</Text>
            <Pressable onPress={() => setAllStaged("NOT ATTENDED")} disabled={isFinalizing}>
              <Text style={styles.mutedLinkText}>Mark all Absent</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.modalRosterList}>
          {meeting.participants.map((p, idx) => {
            const isAttended = stagedAttendance[p.id] === "ATTENDED";
            return (
              <View
                key={p.id}
                style={[
                  styles.modalRosterRow,
                  idx > 0 && styles.modalRosterRowBorder,
                ]}
              >
                <View style={styles.modalRosterIdentity}>
                  <Avatar
                    name={p.user.name}
                    color={p.user.avatarColor}
                    url={p.user.avatarUrl}
                    size="sm"
                  />
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {p.user.name}
                    </Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      {p.user.jobTitle || p.user.email || p.user.department?.name || "Participant"}
                    </Text>
                  </View>
                </View>
                <AttendanceToggle
                  attended={isAttended}
                  disabled={isFinalizing}
                  compact
                  onSelect={(next) =>
                    setStagedAttendance((prev) => ({
                      ...prev,
                      [p.id]: next ? "ATTENDED" : "NOT ATTENDED",
                    }))
                  }
                />
              </View>
            );
          })}
        </View>

        <View style={styles.modalSummaryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.itemSub}>Attendance Progress</Text>
            <Text style={styles.modalSummaryPct}>
              {modalAttendedCount} of {totalCount} present ({modalPct}%)
            </Text>
          </View>
          <ProgressBar
            percent={modalPct}
            tone={modalPct >= 50 ? "success" : "warning"}
          />
        </View>
      </ModalSheet>
    </View>
  );
}

export function DocumentsTab({
  meeting,
  isLocked,
  onReload,
}: {
  meeting: MeetingDetail;
  isLocked: boolean;
  onReload: () => Promise<void>;
}) {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const [uploading, setUploading] = useState(false);

  const canUpload = !isLocked && hasPermission("documents:upload");
  const canDownload = hasPermission("documents:download");
  const canDelete = !isLocked && hasPermission("documents:delete");

  const handleUpload = async (source: "file" | "image") => {
    setUploading(true);
    try {
      const picked =
        source === "file" ? await pickUploadDocument() : await pickUploadImage();
      if (!picked) return;
      const formData = buildDocumentFormData(picked);
      await meetingsApi.uploadDocument(meeting.id, formData);
      await onReload();
      showToast(`Uploaded ${picked.name}`, "success");
    } catch (err: any) {
      showToast(err?.message || "Upload failed.", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (docId: string, name: string) => {
    const ok = await confirm({
      title: "Delete Document",
      message: `Delete "${name}"?`,
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await meetingsApi.deleteDocument(meeting.id, docId);
      await onReload();
      showToast("Document deleted.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to delete document.", "error");
    }
  };

  return (
    <View style={styles.tabBody}>
      {canUpload ? (
        <View style={styles.rowGap}>
          <Button
            variant="primary"
            compact
            loading={uploading}
            onPress={() => handleUpload("file")}
            icon={<Upload size={14} color={COLORS.white} />}
          >
            Upload File
          </Button>
          <Button
            variant="secondary"
            compact
            loading={uploading}
            onPress={() => handleUpload("image")}
            icon={<ImageIcon size={14} color={COLORS.brand} />}
          >
            Attach Image
          </Button>
        </View>
      ) : null}

      {meeting.documents.length === 0 ? (
        <Card>
          <EmptyState
            title="No documents attached"
            description="PDFs, spreadsheets, slides, or images uploaded to this meeting appear here."
          />
        </Card>
      ) : (
        meeting.documents.map((doc) => (
          <Card key={doc.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <View style={styles.docInfo}>
                <FileText size={18} color={COLORS.brand} />
                <View style={styles.flex}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {doc.fileName}
                  </Text>
                  <Text style={styles.itemSub}>
                    {formatFileSize(doc.fileSize)} · {doc.uploadedBy?.name}
                  </Text>
                </View>
              </View>
              <View style={styles.rowGap}>
                <Pressable
                  onPress={() => {
                    getDocumentViewUrl(meeting.id, doc.id);
                    previewOrShareDocument(
                      meeting.id,
                      doc.id,
                      doc.fileName,
                      doc.fileType
                    ).catch((e) => showToast(e.message, "error"));
                  }}
                  style={styles.iconAction}
                >
                  <Eye size={16} color={COLORS.brand} />
                </Pressable>
                {canDownload ? (
                  <Pressable
                    onPress={() =>
                      shareDownloadedDocument(
                        meeting.id,
                        doc.id,
                        doc.fileName,
                        doc.fileType
                      ).catch((e) => showToast(e.message, "error"))
                    }
                    style={styles.iconAction}
                  >
                    <Download size={16} color={COLORS.inkSecondary} />
                  </Pressable>
                ) : null}
                {canDelete ? (
                  <Pressable
                    onPress={() => handleDelete(doc.id, doc.fileName)}
                    style={styles.iconAction}
                  >
                    <Trash2 size={16} color={COLORS.danger} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabBody: { gap: SPACING.md },
  itemCard: { padding: SPACING.md + 2, gap: 8 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  orderBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  orderText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.brand },
  durationText: { fontFamily: FONTS.mono, fontSize: 11.5, color: COLORS.inkMuted },
  itemTitle: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.ink },
  itemSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  actionChipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    paddingTop: 4,
  },
  miniChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  miniChipActive: {
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brandSoft,
  },
  miniChipText: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.inkMuted },
  miniChipTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
  sectionHeading: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  mutedText: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkSubtle, fontStyle: "italic" },
  attendeeNoteBox: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
    paddingTop: 10,
    gap: 6,
  },
  attendeeNoteName: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.inkSecondary },
  linkText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.brand },
  finalizedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: "rgba(11, 122, 107, 0.22)",
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  finalizedText: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.brandDark },
  finalizedSub: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: COLORS.brandDark,
    marginTop: 2,
  },
  warningBanner: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  warningTitle: { color: COLORS.warningText },
  warningSub: { color: COLORS.warningText },
  lockedBanner: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.borderStrong,
  },
  lockedTitle: { color: COLORS.inkSecondary },
  lockedSub: { color: COLORS.inkMuted },
  bannerSub: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 16,
  },
  participantIdentity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  participantFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  attSegmentWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: 2,
    gap: 2,
  },
  attSegmentBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
  },
  attSegmentBtnCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  attSegmentBtnAttended: {
    backgroundColor: COLORS.brand,
  },
  attSegmentBtnAbsent: {
    backgroundColor: COLORS.inkSecondary,
  },
  attSegmentDisabled: {
    opacity: 0.55,
  },
  attSegmentText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  attSegmentTextActive: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  readOnlyAttPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  readOnlyAttPillPresent: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  readOnlyAttPillAbsent: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  readOnlyAttText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  readOnlyAttTextPresent: {
    color: COLORS.successText,
  },
  readOnlyAttTextAbsent: {
    color: COLORS.inkMuted,
  },
  modalFooterRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
  },
  modalInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  modalInfoText: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.brandDark,
  },
  modalRosterLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.inkSecondary,
  },
  mutedLinkText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  dotSep: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.inkSubtle,
  },
  modalRosterList: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    overflow: "hidden",
  },
  modalRosterRow: {
    padding: SPACING.md,
    gap: 8,
  },
  modalRosterRowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  modalRosterIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  modalSummaryCard: {
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 8,
  },
  modalSummaryPct: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.ink,
  },
  declineNote: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.dangerText,
    backgroundColor: COLORS.dangerBg,
    padding: 8,
    borderRadius: RADII.sm,
  },
  docInfo: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  iconAction: {
    padding: 6,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryEditWrap: {
    gap: SPACING.sm,
    paddingTop: 4,
  },
  helperHint: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: COLORS.inkSubtle,
  },
  summaryEditActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  summaryViewWrap: {
    gap: 8,
    paddingTop: 4,
  },
  summaryViewerBox: {
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  recordedMeta: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  recordedAuthor: {
    fontFamily: FONTS.bold,
    color: COLORS.inkSecondary,
  },
  summaryEmptyBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    backgroundColor: COLORS.canvas,
  },
  summaryEmptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.inkSecondary,
    textAlign: "center",
  },
  summaryEmptySub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
    textAlign: "center",
    lineHeight: 17,
  },
  rowGapWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
  },
  workflowPendingCard: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  workflowReadyCard: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  workflowRequestCard: {
    backgroundColor: COLORS.brandTint,
    borderColor: COLORS.brandLight,
  },
  workflowTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  workflowSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
});
