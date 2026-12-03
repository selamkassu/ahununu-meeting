import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Pencil,
  Play,
  Printer,
  ShieldCheck,
  Signature,
  Unlock,
  Video,
  XCircle,
} from "lucide-react-native";
import { meetingsApi } from "../../../api/meetings.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { MeetingApprovalModal } from "../../../components/meetings/MeetingApprovalModal";
import {
  ActionsTab,
  AgendaTab,
  DecisionsTab,
  DocumentsTab,
  MinutesTab,
  ParticipantsTab,
} from "../../../components/meetings/MeetingDetailTabs";
import {
  formatMeetingStatusLabel,
  MeetingStatusSheet,
  MeetingStatusTrigger,
} from "../../../components/meetings/MeetingStatusPicker";
import { ParticipantSigningModal } from "../../../components/meetings/ParticipantSigningModal";
import { Avatar } from "../../../components/ui/Avatar";
import {
  ForceApprovedBadge,
  PriorityBadge,
  StatusBadge,
} from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { CodeChip } from "../../../components/ui/CodeChip";
import { useAlert } from "../../../components/ui/ConfirmDialog";
import { Field, Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContext";
import { useNotifications } from "../../../context/NotificationContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import { isLockedMeeting, type MeetingDetail, type MeetingStatus } from "../../../types";
import { exportMeetingMinutesPdf } from "../../../utils/exportReport";
import { formatFullDate, stripHtml } from "../../../utils/formatters";
import {
  canEditMeetingRecord,
  canManageMeetingWorkflow,
  canRequestMeetingSignatures,
  canShowCompleteMeeting,
} from "../../../utils/permissions";
import { useMeetingClock } from "../../../utils/useMeetingClock";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "agenda", label: "Agenda", permission: "agenda:view" },
  { key: "minutes", label: "Minutes", permission: "minutes:view" },
  { key: "decisions", label: "Decisions", permission: "decisions:view" },
  { key: "actions", label: "Actions", permission: "action_items:view" },
  { key: "participants", label: "Participants" },
  { key: "documents", label: "Documents", permission: "documents:view" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function MeetingDetailContent() {
  const { id, tab: rawTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { user, hasPermission } = useAuth();
  const { refresh: refreshNotifications } = useNotifications();
  const { showToast } = useToast();
  const { alert, confirm } = useAlert();
  const queryClient = useQueryClient();

  const visibleTabs = useMemo(
    () => TABS.filter((t) => !("permission" in t) || !t.permission || hasPermission(t.permission)),
    [hasPermission]
  );

  const [tab, setTab] = useState<TabKey>(() => {
    const normalized = rawTab?.toLowerCase();
    if (normalized === "action-items" || normalized === "actions") return "actions";
    const found = TABS.find((t) => t.key === normalized);
    return found ? found.key : "overview";
  });

  useEffect(() => {
    if (rawTab) {
      const normalized = rawTab.toLowerCase();
      const target =
        normalized === "action-items" ? "actions" : (normalized as TabKey);
      if (visibleTabs.some((t) => t.key === target)) {
        setTab(target);
      }
    }
  }, [rawTab, visibleTabs]);

  // Workflow Modals
  const [signModalOpen, setSignModalOpen] = useState(false);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [declineModalOpen, setDeclineModalOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("Due to another meeting");
  const [postponeModalOpen, setPostponeModalOpen] = useState(false);
  const [postponeReason, setPostponeReason] = useState("");
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockTargetStatus, setUnlockTargetStatus] = useState("IN_PROGRESS");
  const [unlockReason, setUnlockReason] = useState("");
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const {
    data: meeting,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["meeting", id],
    queryFn: () => meetingsApi.getById(id!),
    enabled: Boolean(id),
  });

  const clockTargets = useMemo(() => (meeting ? [meeting] : []), [meeting]);
  const [nowMs, refreshNow] = useMeetingClock(clockTargets);

  const reloadAll = async () => {
    refreshNow();
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: ["meetings"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  };

  const hasAdminOverride = hasPermission("ADMIN_OVERRIDE");
  const isLocked = isLockedMeeting(meeting?.status);
  const canManage = canManageMeetingWorkflow(meeting ?? null, user, hasPermission);
  const canEditInfo = meeting
    ? canEditMeetingRecord(meeting, user, hasPermission, nowMs)
    : false;

  const hasContentForCompletion = useMemo(() => {
    if (!meeting) return false;
    const hasSummary = meeting.minutes.some((m) => stripHtml(m.content).length > 0);
    return (
      hasSummary ||
      meeting.decisions.length > 0 ||
      meeting.actionItems.length > 0
    );
  }, [meeting]);

  const myParticipant = useMemo(
    () => meeting?.participants.find((p) => p.user?.id === user?.id),
    [meeting?.participants, user?.id]
  );

  const requiredSignersCount = useMemo(() => {
    if (!meeting) return 0;
    const ids = new Set(meeting.participants.map((p) => p.user.id));
    if (meeting.organizer?.id) ids.add(meeting.organizer.id);
    return ids.size;
  }, [meeting]);

  const signedCount = meeting?.participantSignatures?.length ?? 0;
  const hasUserSigned = Boolean(
    user && meeting?.participantSignatures?.some((s) => s.userId === user.id)
  );
  const isEligibleSigner = Boolean(
    user &&
      meeting &&
      (meeting.organizer?.id === user.id ||
        meeting.participants.some((p) => p.user.id === user.id) ||
        hasPermission("minutes:sign") ||
        hasAdminOverride)
  );

  const canShowApprove = Boolean(
    meeting &&
      !["APPROVED", "CANCELLED", "POSTPONED"].includes(meeting.status) &&
      (hasAdminOverride || hasPermission("meetings:approve")) &&
      (meeting.status === "READY_FOR_APPROVAL" ||
        ((meeting.status === "PENDING_SIGNATURES" ||
          meeting.status === "COMPLETED") &&
          hasAdminOverride))
  );

  const canRequestSignatures = canRequestMeetingSignatures({
    meeting: meeting ?? null,
    user,
    hasPerm: hasPermission,
  });

  const canShowComplete = canShowCompleteMeeting({
    meeting: meeting ?? null,
    user,
    hasPerm: hasPermission,
    hasContent: hasContentForCompletion,
  });

  const canShowEditInfo = Boolean(
    meeting && canEditInfo && meeting.status !== "POSTPONED"
  );

  const handleEditInfoPress = async () => {
    if (!meeting) return;
    const liveNow = refreshNow();
    if (!canEditMeetingRecord(meeting, user, hasPermission, liveNow)) {
      await alert({
        title: isLockedMeeting(meeting.status)
          ? "Meeting is Locked"
          : "Meeting Already Started",
        message: isLockedMeeting(meeting.status)
          ? `This meeting is locked (${formatMeetingStatusLabel(meeting.status)}). It must be unlocked first before editing details.`
          : "Editing created meeting details is only permitted before the meeting starts.",
        tone: "warning",
      });
      return;
    }
    router.push(`/(app)/meetings/create?id=${meeting.id}` as any);
  };

  const handleInvitation = async (
    status: "ACCEPTED" | "REJECTED",
    reason?: string
  ) => {
    if (!meeting) return;
    setBusyAction(true);
    try {
      await meetingsApi.respondToInvitation(meeting.id, {
        status,
        rejectionReason:
          status === "REJECTED"
            ? reason?.trim() || "Due to another meeting"
            : null,
      });
      setDeclineModalOpen(false);
      await reloadAll();
      refreshNotifications().catch(() => {});
      showToast(
        status === "ACCEPTED" ? "Invitation accepted." : "Invitation declined.",
        "success"
      );
    } catch (err: any) {
      showToast(err?.message || "Failed to submit RSVP.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleStartMeeting = async () => {
    if (!meeting) return;
    setBusyAction(true);
    try {
      const updated = await meetingsApi.update(meeting.id, { status: "IN_PROGRESS" });
      updateCachedMeeting(updated);
      showToast("Meeting is now In Progress.", "success");
    } catch (err: any) {
      showToast(err?.message || "Could not start meeting.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleCompleteMeeting = async () => {
    if (!meeting) return;
    if (!hasContentForCompletion) {
      await alert({
        title: "Content Required",
        message:
          "Record at least one of Meeting Summary, Decisions, or Action Items before completing this meeting.",
        tone: "warning",
      });
      return;
    }
    setBusyAction(true);
    try {
      const updated = await meetingsApi.complete(meeting.id);
      updateCachedMeeting(updated);
      showToast("Meeting marked Completed.", "success");
    } catch (err: any) {
      showToast(err?.message || "Could not complete meeting.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleRequestSignatures = async () => {
    if (!meeting || busyAction) return;
    if (!hasContentForCompletion) {
      await alert({
        title: "Meeting Content Required",
        message:
          "Please complete at least one of the following: Meeting Summary, Action Items, or Decisions before submitting for approval.",
        tone: "warning",
        confirmLabel: "Understood",
      });
      return;
    }
    const wasPending = meeting.status === "PENDING_SIGNATURES";
    setBusyAction(true);
    try {
      const updated = await meetingsApi.requestSignatures(meeting.id);
      updateCachedMeeting(updated);
      refreshNotifications().catch(() => {});
      showToast(
        wasPending
          ? "Signature requests resent to unsigned participants."
          : "Digital signature collection initiated.",
        "success"
      );
    } catch (err: any) {
      await alert({
        title: "Signature Initiation Failed",
        message: err?.message || "Failed to request signatures.",
        tone: "danger",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handlePostpone = async () => {
    if (!meeting) return;
    setBusyAction(true);
    try {
      const updated = await meetingsApi.update(meeting.id, {
        status: "POSTPONED",
        postponementReason: postponeReason.trim() || null,
      });
      setPostponeModalOpen(false);
      updateCachedMeeting(updated);
      refreshNotifications().catch(() => {});
      showToast("Meeting postponed.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to postpone meeting.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleCancelMeeting = async () => {
    if (!meeting) return;
    const ok = await confirm({
      title: "Cancel Meeting",
      message:
        "Are you sure you want to cancel this meeting? All participants and the organizer will receive a cancellation notification.",
      tone: "danger",
      confirmLabel: "Yes, Cancel Meeting",
      cancelLabel: "Keep Meeting",
    });
    if (!ok) return;
    setBusyAction(true);
    try {
      const updated = await meetingsApi.update(meeting.id, { status: "CANCELLED" });
      updateCachedMeeting(updated);
      refreshNotifications().catch(() => {});
      showToast("Meeting cancelled.", "info");
    } catch (err: any) {
      await alert({
        title: "Status Update Error",
        message: err?.message || "Failed to cancel meeting.",
        tone: "danger",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleStatusSelect = async (nextStatus: MeetingStatus) => {
    if (!meeting || nextStatus === meeting.status || busyAction) return;

    if (isLocked && !hasAdminOverride) {
      await alert({
        title: "Meeting is Locked",
        message:
          "This meeting is strictly read-only. It must be unlocked first by an administrator with ADMIN_OVERRIDE permission providing a reason before any status changes can be made.",
        tone: "warning",
      });
      return;
    }

    if (nextStatus === "POSTPONED") {
      setPostponeReason(meeting.postponementReason || "");
      setPostponeModalOpen(true);
      return;
    }

    if (nextStatus === "CANCELLED") {
      await handleCancelMeeting();
      return;
    }

    if (nextStatus === "COMPLETED" && !hasContentForCompletion) {
      await alert({
        title: "Completion Blocked",
        message:
          "To complete the meeting, at least one of the three sections (Meeting Summary, Decision, or Action Item) must contain content. Completing the meeting is blocked only if all three are empty at the same time.",
        tone: "warning",
        confirmLabel: "Understood",
      });
      return;
    }

    if (
      (nextStatus === "READY_FOR_APPROVAL" || nextStatus === "PENDING_SIGNATURES") &&
      !hasContentForCompletion
    ) {
      await alert({
        title: "Meeting Content Required",
        message:
          "Please complete at least one of the following: Meeting Summary, Action Items, or Decisions before submitting for approval.",
        tone: "warning",
        confirmLabel: "Understood",
      });
      return;
    }

    setBusyAction(true);
    try {
      const updated = await meetingsApi.update(meeting.id, { status: nextStatus });
      updateCachedMeeting(updated);
      refreshNotifications().catch(() => {});
      showToast(
        `Status updated to ${formatMeetingStatusLabel(nextStatus)}.`,
        "success"
      );
    } catch (err: any) {
      await alert({
        title: "Status Update Error",
        message: err?.message || "Failed to update status.",
        tone: "danger",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleUnlock = async () => {
    if (!meeting) return;
    if (!unlockReason.trim()) {
      showToast("Please specify an unlock reason.", "error");
      return;
    }
    setBusyAction(true);
    try {
      await meetingsApi.unlock(meeting.id, {
        targetStatus: unlockTargetStatus,
        reason: unlockReason.trim(),
      });
      setUnlockModalOpen(false);
      setUnlockReason("");
      await reloadAll();
      showToast("Meeting unlocked.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to unlock meeting.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  if (isLoading && !meeting) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  if (error || !meeting) {
    return (
      <View style={styles.errorWrap}>
        <Card style={styles.errorCard}>
          <Text style={styles.errorTitle}>Unable to Access Meeting</Text>
          <Text style={styles.errorMsg}>
            {(error as Error)?.message || "Meeting not found or access denied."}
          </Text>
          <Button variant="primary" compact onPress={() => router.back()}>
            Go Back
          </Button>
        </Card>
      </View>
    );
  }

  const updateCachedMeeting = (updated: MeetingDetail) => {
    queryClient.setQueryData<MeetingDetail>(["meeting", id], (prev) =>
      prev ? { ...prev, ...updated } : updated
    );
    reloadAll();
  };

  const sigPct =
    requiredSignersCount > 0
      ? Math.round((signedCount / requiredSignersCount) * 100)
      : 0;

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: meeting.code,
          headerRight: () =>
            canShowEditInfo ? (
              <Pressable
                onPress={() => {
                  void handleEditInfoPress();
                }}
                hitSlop={8}
              >
                <Pencil size={18} color={COLORS.brand} />
              </Pressable>
            ) : null,
        }}
      />

      {/* Persistent Web-Parity Session Command Header */}
      <View style={styles.commandHeader}>
        <View style={styles.commandTopRow}>
          <View style={styles.commandTitleCol}>
            <View style={styles.badgeRow}>
              <CodeChip>{meeting.code}</CodeChip>
              <PriorityBadge priority={meeting.priority} />
              {meeting.forceApproved ? <ForceApprovedBadge /> : null}
            </View>
            <Text style={styles.commandTitle} numberOfLines={2}>
              {meeting.title}
            </Text>
          </View>
          <MeetingStatusTrigger
            status={meeting.status}
            interactive={canManage}
            locked={isLocked && !hasAdminOverride}
            busy={busyAction}
            onPress={() => setStatusSheetOpen(true)}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.commandActionsRow}
        >
          <Button
            variant="secondary"
            compact
            onPress={() =>
              exportMeetingMinutesPdf(meeting).catch((e) =>
                showToast(e?.message || "Could not print minutes.", "error")
              )
            }
            icon={<Printer size={13} color={COLORS.inkSecondary} />}
          >
            Print Minutes
          </Button>

          {canShowEditInfo ? (
            <Button
              variant="secondary"
              compact
              onPress={() => {
                void handleEditInfoPress();
              }}
              icon={<Pencil size={13} color={COLORS.brand} />}
            >
              Edit Info
            </Button>
          ) : null}

          {canManage && meeting.status === "SCHEDULED" ? (
            <Button
              variant="primary"
              compact
              loading={busyAction}
              onPress={handleStartMeeting}
              icon={<Play size={13} color={COLORS.white} />}
            >
              Start Meeting
            </Button>
          ) : null}

          {isLocked && hasAdminOverride ? (
            <Button
              variant="warning"
              compact
              onPress={() => setUnlockModalOpen(true)}
              icon={<Unlock size={13} color={COLORS.white} />}
            >
              Unlock
            </Button>
          ) : null}

          {canManage &&
          !isLocked &&
          !["POSTPONED", "APPROVED", "CANCELLED"].includes(meeting.status) ? (
            <Button
              variant="secondary"
              compact
              onPress={() => {
                setPostponeReason(meeting.postponementReason || "");
                setPostponeModalOpen(true);
              }}
              icon={<CalendarClock size={13} color={COLORS.warning} />}
            >
              Postpone
            </Button>
          ) : null}

          {canManage && !isLocked && meeting.status === "POSTPONED" ? (
            <Button
              variant="warning"
              compact
              onPress={() =>
                router.push(`/(app)/meetings/create?id=${meeting.id}` as any)
              }
              icon={<CalendarClock size={13} color={COLORS.white} />}
            >
              Reschedule Meeting
            </Button>
          ) : null}

          {canRequestSignatures ? (
            <Button
              variant="secondary"
              compact
              loading={busyAction}
              onPress={handleRequestSignatures}
              icon={<Signature size={13} color={COLORS.brand} />}
            >
              {meeting.status === "PENDING_SIGNATURES"
                ? "Resend Signatures"
                : "Request Signatures"}
            </Button>
          ) : null}

          {canShowComplete ? (
            <Button
              variant="secondary"
              compact
              loading={busyAction}
              onPress={handleCompleteMeeting}
              icon={<CheckCircle2 size={13} color={COLORS.success} />}
            >
              Complete Meeting
            </Button>
          ) : null}

          {canShowApprove ? (
            <Button
              variant="primary"
              compact
              onPress={() => setApproveModalOpen(true)}
              icon={<ShieldCheck size={13} color={COLORS.white} />}
            >
              Approve Meeting
            </Button>
          ) : null}
        </ScrollView>
      </View>

      {/* Horizontal Sub-Tab Bar */}
      <View style={styles.tabStripWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabStrip}
        >
          {visibleTabs.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Text
                  style={[styles.tabText, active && styles.tabTextActive]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => reloadAll()}
            tintColor={COLORS.brand}
            colors={[COLORS.brand]}
          />
        }
      >
        {/* Postponed Meeting Banner */}
        {meeting.status === "POSTPONED" ? (
          <View style={styles.postponedBanner}>
            <CalendarClock size={17} color={COLORS.warningText} />
            <View style={styles.flex}>
              <Text style={styles.postponedTitle}>Meeting Has Been Postponed</Text>
              <Text style={styles.postponedSub}>
                {meeting.postponementReason
                  ? `Reason: ${meeting.postponementReason}`
                  : "Scheduled session postponed. Reschedule to set a new date and time."}
              </Text>
            </View>
            {canManage ? (
              <Button
                variant="warning"
                compact
                onPress={() =>
                  router.push(`/(app)/meetings/create?id=${meeting.id}` as any)
                }
              >
                Reschedule
              </Button>
            ) : null}
          </View>
        ) : null}

        {/* Lock Banner */}
        {isLocked ? (
          <View style={styles.lockBanner}>
            <Lock size={16} color={COLORS.inkSecondary} />
            <View style={styles.flex}>
              <Text style={styles.lockTitle}>
                Meeting Locked ({meeting.status.replace(/_/g, " ")})
              </Text>
              {meeting.bypassReason ? (
                <Text style={styles.lockSub}>{meeting.bypassReason}</Text>
              ) : null}
            </View>
            {hasAdminOverride ? (
              <Button
                variant="secondary"
                compact
                onPress={() => setUnlockModalOpen(true)}
                icon={<Unlock size={13} color={COLORS.brand} />}
              >
                Unlock
              </Button>
            ) : null}
          </View>
        ) : null}

        {tab === "overview" ? (
          <View style={styles.overviewStack}>
            {/* Hero Summary Card */}
            <Card style={styles.heroCard}>
              <View style={styles.badgeRow}>
                <CodeChip>{meeting.code}</CodeChip>
                <PriorityBadge priority={meeting.priority} />
                <StatusBadge status={meeting.status} />
                {meeting.forceApproved ? <ForceApprovedBadge /> : null}
              </View>
              <Text style={styles.heroTitle}>{meeting.title}</Text>
              {meeting.description ? (
                <Text style={styles.heroDesc}>{meeting.description}</Text>
              ) : null}

              <View style={styles.infoGrid}>
                <View style={styles.infoLine}>
                  <CalendarDays size={15} color={COLORS.brand} />
                  <Text style={styles.infoText}>
                    {formatFullDate(meeting.date)}
                  </Text>
                </View>
                <View style={styles.infoLine}>
                  <Clock size={15} color={COLORS.brand} />
                  <Text style={styles.infoText}>
                    {meeting.startTime} – {meeting.endTime} · {meeting.department?.name}
                  </Text>
                </View>
                {meeting.location ? (
                  <View style={styles.infoLine}>
                    <MapPin size={15} color={COLORS.inkMuted} />
                    <Text style={styles.infoText}>{meeting.location}</Text>
                  </View>
                ) : null}
                {meeting.onlineLink ? (
                  <Pressable
                    onPress={() => Linking.openURL(meeting.onlineLink!).catch(() => {})}
                    style={styles.infoLine}
                  >
                    <Video size={15} color={COLORS.brand} />
                    <Text style={styles.onlineLink} numberOfLines={1}>
                      Join Online Meeting
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.organizerFooter}>
                <Avatar
                  name={meeting.organizer?.name || "Organizer"}
                  color={meeting.organizer?.avatarColor}
                  url={meeting.organizer?.avatarUrl}
                  size="sm"
                />
                <View>
                  <Text style={styles.orgLabel}>Organizer</Text>
                  <Text style={styles.orgName}>{meeting.organizer?.name}</Text>
                </View>
              </View>
            </Card>

            {/* Participant Invitation RSVP Card */}
            {myParticipant && !isLocked ? (
              <Card style={styles.cardPad}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>Your Invitation</Text>
                  <StatusBadge status={myParticipant.status} />
                </View>
                <View style={styles.btnRow}>
                  <Button
                    variant="primary"
                    compact
                    loading={busyAction}
                    disabled={myParticipant.status === "ACCEPTED"}
                    onPress={() => handleInvitation("ACCEPTED")}
                    icon={<CheckCircle2 size={14} color={COLORS.white} />}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    compact
                    loading={busyAction}
                    onPress={() => setDeclineModalOpen(true)}
                    icon={<XCircle size={14} color={COLORS.danger} />}
                  >
                    Decline
                  </Button>
                </View>
              </Card>
            ) : null}

            {/* Digital Signatures & Approval Workflow Card */}
            <Card style={styles.cardPad}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Signatures & Certification</Text>
                <Text style={styles.sigProgressLabel}>
                  {signedCount}/{requiredSignersCount} ({sigPct}%)
                </Text>
              </View>
              <ProgressBar
                percent={sigPct}
                tone={signedCount >= requiredSignersCount ? "success" : "brand"}
              />

              <View style={styles.btnRow}>
                {meeting.status === "PENDING_SIGNATURES" &&
                isEligibleSigner &&
                !hasUserSigned ? (
                  <Button
                    variant="primary"
                    compact
                    onPress={() => setSignModalOpen(true)}
                    icon={<Signature size={14} color={COLORS.white} />}
                  >
                    Affix Signature
                  </Button>
                ) : null}

                {hasUserSigned ? (
                  <Button
                    variant="secondary"
                    compact
                    onPress={() => setSignModalOpen(true)}
                    icon={<Signature size={14} color={COLORS.brand} />}
                  >
                    View My Signature
                  </Button>
                ) : null}

                {canRequestSignatures ? (
                  <Button
                    variant="primary"
                    compact
                    loading={busyAction}
                    onPress={handleRequestSignatures}
                    icon={<Signature size={14} color={COLORS.white} />}
                  >
                    {meeting.status === "PENDING_SIGNATURES"
                      ? "Resend Signatures"
                      : "Request Signatures"}
                  </Button>
                ) : null}

                {canShowApprove ? (
                  <Button
                    variant="primary"
                    compact
                    onPress={() => setApproveModalOpen(true)}
                    icon={<ShieldCheck size={14} color={COLORS.white} />}
                  >
                    Approve Meeting
                  </Button>
                ) : null}
              </View>
            </Card>

            {/* Lifecycle Status Controls */}
            {canManage && !isLocked ? (
              <Card style={styles.cardPad}>
                <Text style={styles.cardTitle}>Session Controls</Text>
                <View style={styles.btnRow}>
                  {meeting.status === "SCHEDULED" ? (
                    <Button
                      variant="primary"
                      compact
                      loading={busyAction}
                      onPress={handleStartMeeting}
                      icon={<Play size={14} color={COLORS.white} />}
                    >
                      Start Meeting
                    </Button>
                  ) : null}
                  {["SCHEDULED", "IN_PROGRESS"].includes(meeting.status) ? (
                    <Button
                      variant="secondary"
                      compact
                      loading={busyAction}
                      onPress={handleCompleteMeeting}
                      icon={<CheckCircle2 size={14} color={COLORS.success} />}
                    >
                      Complete
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    compact
                    onPress={() => {
                      setPostponeReason(meeting.postponementReason || "");
                      setPostponeModalOpen(true);
                    }}
                    icon={<CalendarClock size={14} color={COLORS.warning} />}
                  >
                    Postpone
                  </Button>
                  <Button
                    variant="danger"
                    compact
                    onPress={handleCancelMeeting}
                  >
                    Cancel Meeting
                  </Button>
                </View>
              </Card>
            ) : null}
          </View>
        ) : tab === "agenda" ? (
          <AgendaTab
            meeting={meeting}
            canManage={canManage}
            isLocked={isLocked && !hasAdminOverride}
            onReload={reloadAll}
          />
        ) : tab === "minutes" ? (
          <MinutesTab
            meeting={meeting}
            canManage={canManage}
            isLocked={isLocked && !hasAdminOverride}
            onReload={reloadAll}
            canRequestSignatures={canRequestSignatures}
            requestingSignatures={busyAction}
            onRequestSignatures={handleRequestSignatures}
            hasContentForCompletion={hasContentForCompletion}
            isEligibleSigner={isEligibleSigner}
            hasUserSigned={hasUserSigned}
            signedCount={signedCount}
            requiredSignersCount={requiredSignersCount}
            onOpenSignModal={() => setSignModalOpen(true)}
            canApprove={canShowApprove}
            onOpenApproveModal={() => setApproveModalOpen(true)}
          />
        ) : tab === "decisions" ? (
          <DecisionsTab
            meeting={meeting}
            canManage={canManage}
            isLocked={isLocked && !hasAdminOverride}
            onReload={reloadAll}
          />
        ) : tab === "actions" ? (
          <ActionsTab
            meeting={meeting}
            canManage={canManage}
            isLocked={isLocked && !hasAdminOverride}
            onReload={reloadAll}
          />
        ) : tab === "participants" ? (
          <ParticipantsTab
            meeting={meeting}
            canManage={canManage}
            isLocked={isLocked && !hasAdminOverride}
            onReload={reloadAll}
            onMeetingUpdated={updateCachedMeeting}
            onStartMeeting={handleStartMeeting}
          />
        ) : (
          <DocumentsTab
            meeting={meeting}
            isLocked={isLocked && !hasAdminOverride}
            onReload={reloadAll}
          />
        )}
      </ScrollView>

      <MeetingStatusSheet
        open={statusSheetOpen}
        currentStatus={meeting.status}
        onClose={() => setStatusSheetOpen(false)}
        onSelect={handleStatusSelect}
      />

      <ParticipantSigningModal
        open={signModalOpen}
        onClose={() => setSignModalOpen(false)}
        meeting={meeting}
        onSignSuccess={updateCachedMeeting}
      />

      <MeetingApprovalModal
        open={approveModalOpen}
        onClose={() => setApproveModalOpen(false)}
        meeting={meeting}
        onApproveSuccess={updateCachedMeeting}
      />

      {/* Decline Invitation Modal */}
      <ModalSheet
        open={declineModalOpen}
        onClose={() => setDeclineModalOpen(false)}
        title="Decline Meeting Invitation"
        footer={
          <Button
            variant="danger"
            loading={busyAction}
            onPress={() => handleInvitation("REJECTED", declineReason)}
          >
            Confirm Decline
          </Button>
        }
      >
        <Field label="Reason for Declining">
          <Input
            value={declineReason}
            onChangeText={setDeclineReason}
            placeholder="Due to another meeting..."
            multiline
          />
        </Field>
      </ModalSheet>

      {/* Postpone Modal */}
      <ModalSheet
        open={postponeModalOpen}
        onClose={() => setPostponeModalOpen(false)}
        title="Postpone Meeting"
        footer={
          <Button variant="warning" loading={busyAction} onPress={handlePostpone}>
            Postpone Meeting
          </Button>
        }
      >
        <Field label="Postponement Reason">
          <Input
            value={postponeReason}
            onChangeText={setPostponeReason}
            placeholder="Reason communicated to attendees..."
            multiline
          />
        </Field>
      </ModalSheet>

      {/* Admin Unlock Modal */}
      <ModalSheet
        open={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        title="Unlock Meeting (Admin Override)"
        footer={
          <Button variant="primary" loading={busyAction} onPress={handleUnlock}>
            Unlock Meeting
          </Button>
        }
      >
        <Field label="Target Status">
          <View style={styles.btnRow}>
            {["IN_PROGRESS", "PENDING_SIGNATURES", "COMPLETED", "SCHEDULED"].map(
              (st) => (
                <Pressable
                  key={st}
                  onPress={() => setUnlockTargetStatus(st)}
                  style={[
                    styles.miniChip,
                    unlockTargetStatus === st && styles.miniChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      unlockTargetStatus === st && styles.miniChipTextActive,
                    ]}
                  >
                    {st.replace(/_/g, " ")}
                  </Text>
                </Pressable>
              )
            )}
          </View>
        </Field>
        <Field label="Audit Reason" required>
          <Input
            value={unlockReason}
            onChangeText={setUnlockReason}
            placeholder="Explain why this locked meeting is being unlocked..."
            multiline
          />
        </Field>
      </ModalSheet>
    </View>
  );
}

export default function MeetingDetailScreen() {
  return (
    <PermissionGate permission="meetings:view" resourceName="Meeting Details">
      <MeetingDetailContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, minHeight: 0, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  errorWrap: { flex: 1, justifyContent: "center", padding: SPACING.xl },
  errorCard: { padding: SPACING.xl, gap: SPACING.md, alignItems: "flex-start" },
  errorTitle: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.danger },
  errorMsg: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkBody },
  commandHeader: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
    gap: 8,
  },
  commandTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  commandTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  commandTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15.5,
    color: COLORS.ink,
    lineHeight: 20,
  },
  commandActionsRow: {
    gap: 8,
    paddingVertical: 2,
    alignItems: "center",
  },
  postponedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  postponedTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.warningText,
  },
  postponedSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.warningText,
    marginTop: 2,
  },
  tabStripWrap: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tabStrip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 8,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceSubtle,
  },
  tabPillActive: { backgroundColor: COLORS.brand },
  tabText: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.inkBody },
  tabTextActive: { fontFamily: FONTS.bold, color: COLORS.white },
  scrollContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 36 },
  lockBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  lockTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.inkSecondary },
  lockSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  overviewStack: { gap: SPACING.md },
  heroCard: { padding: SPACING.lg, gap: 10 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  heroTitle: { fontFamily: FONTS.bold, fontSize: 19, color: COLORS.ink, lineHeight: 25 },
  heroDesc: { fontFamily: FONTS.regular, fontSize: 13.5, color: COLORS.inkBody, lineHeight: 20 },
  infoGrid: { gap: 8, paddingTop: 4 },
  infoLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  infoText: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.inkSecondary, flex: 1 },
  onlineLink: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.brand,
    textDecorationLine: "underline",
  },
  organizerFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  orgLabel: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.inkMuted },
  orgName: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.ink },
  cardPad: { padding: SPACING.lg, gap: 10 },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 14.5, color: COLORS.ink },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sigProgressLabel: { fontFamily: FONTS.monoBold, fontSize: 12, color: COLORS.brand },
  btnRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  miniChipActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  miniChipText: { fontFamily: FONTS.medium, fontSize: 11.5, color: COLORS.inkBody },
  miniChipTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
});
