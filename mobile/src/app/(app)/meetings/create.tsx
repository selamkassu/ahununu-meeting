import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  Lock,
  Plus,
  Trash2,
  Users,
} from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { meetingsApi } from "../../../api/meetings.api";
import { formatMeetingStatusLabel } from "../../../components/meetings/MeetingStatusPicker";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Field, Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { SearchableUserSheet } from "../../../components/ui/SearchableUserSheet";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import type { Priority } from "../../../types";
import {
  formatTimeHHmm,
  getLocalDateString,
  timeToMinutes,
} from "../../../utils/formatters";
import {
  getMeetingEditAccess,
  type MeetingEditBlockReason,
} from "../../../utils/permissions";
import { useMeetingClock } from "../../../utils/useMeetingClock";

const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

interface AgendaDraft {
  title: string;
  presenter: string;
  durationMin: string;
}

function getBlockedEditInfo(
  status: string,
  reason: MeetingEditBlockReason,
  hasAdminOverride: boolean
): { title: string; message: string } {
  if (reason === "LOCKED") {
    const label = formatMeetingStatusLabel(status);
    return {
      title: "Session Record Locked",
      message: hasAdminOverride
        ? `This meeting is locked (${label}). Unlock it from Meeting Details before editing meeting details.`
        : `This meeting is locked (${label}) and cannot have its details edited.`,
    };
  }
  if (reason === "STARTED") {
    return {
      title: "Meeting Already Started",
      message:
        "Editing created meeting details is only permitted before the meeting starts. This session is already in progress or its scheduled start time has passed.",
    };
  }
  return {
    title: "Editing Restricted",
    message: "You do not have permission to edit this meeting's details.",
  };
}

export default function MeetingCreateOrEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { user, hasPermission } = useAuth();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dateObj, setDateObj] = useState(() => new Date());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [location, setLocation] = useState("");
  const [onlineLink, setOnlineLink] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [departmentId, setDepartmentId] = useState("");
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [agendaItems, setAgendaItems] = useState<AgendaDraft[]>([
    { title: "", presenter: "", durationMin: "15" },
  ]);

  const [pickerMode, setPickerMode] = useState<"date" | "start" | "end" | null>(
    null
  );
  const [deptSheetOpen, setDeptSheetOpen] = useState(false);
  const [userSheetOpen, setUserSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: adminApi.listDepartments,
  });

  const { data: users = [] } = useQuery({
    queryKey: ["users"],
    queryFn: () => adminApi.listUsers(),
  });

  const {
    data: existing,
    isLoading: loadingExisting,
    error: existingError,
  } = useQuery({
    queryKey: ["meeting", id],
    queryFn: () => meetingsApi.getById(id!),
    enabled: isEditing,
  });

  const clockTargets = useMemo(() => (existing ? [existing] : []), [existing]);
  const [nowMs, refreshNow] = useMeetingClock(clockTargets);
  const hasAdminOverride = hasPermission("ADMIN_OVERRIDE");
  const editAccess = useMemo(
    () =>
      getMeetingEditAccess({
        meeting: existing,
        user,
        hasPerm: hasPermission,
        nowMs,
      }),
    [existing, user, hasPermission, nowMs]
  );
  const isPostponed = existing?.status === "POSTPONED";
  const isEditBlocked =
    isEditing &&
    Boolean(existing) &&
    !(isPostponed ? editAccess.canReschedule : editAccess.canEditDetails);
  const formDisabled = isEditBlocked || submitting;
  const blockedInfo = existing
    ? getBlockedEditInfo(
        existing.status,
        editAccess.blockReason,
        hasAdminOverride
      )
    : null;

  useEffect(() => {
    if (!isEditing && departments.length > 0 && !departmentId) {
      setDepartmentId(departments[0].id);
    }
  }, [isEditing, departments, departmentId]);

  useEffect(() => {
    if (existing) {
      setTitle(existing.title || "");
      setDescription(existing.description || "");
      const parsedDate = new Date(existing.date);
      if (!Number.isNaN(parsedDate.getTime())) setDateObj(parsedDate);
      setStartTime(existing.startTime || "09:00");
      setEndTime(existing.endTime || "10:00");
      setLocation(existing.location || "");
      setOnlineLink(existing.onlineLink || "");
      setPriority(existing.priority || "MEDIUM");
      setDepartmentId(existing.department?.id || "");
      setParticipantIds(
        (existing.participants || [])
          .map((p) => p.user?.id)
          .filter(Boolean)
      );
    }
  }, [existing]);

  const selectedDept = departments.find((d) => d.id === departmentId);

  const handleSubmit = async () => {
    setError(null);
    if (isEditing && existing) {
      const liveNow = refreshNow();
      const liveAccess = getMeetingEditAccess({
        meeting: existing,
        user,
        hasPerm: hasPermission,
        nowMs: liveNow,
      });
      const liveAllowed =
        existing.status === "POSTPONED"
          ? liveAccess.canReschedule
          : liveAccess.canEditDetails;
      if (!liveAllowed) {
        const info = getBlockedEditInfo(
          existing.status,
          liveAccess.blockReason,
          hasAdminOverride
        );
        setError(info.message);
        return;
      }
    }
    if (title.trim().length < 3) {
      setError("Meeting title must be at least 3 characters.");
      return;
    }
    if (!departmentId) {
      setError("Please select a department.");
      return;
    }
    if (participantIds.length === 0) {
      setError("Select at least one participant.");
      return;
    }
    const startMins = timeToMinutes(startTime);
    const endMins = timeToMinutes(endTime);
    if (endMins <= startMins || endMins - startMins < 5) {
      setError("End time must be at least 5 minutes after start time.");
      return;
    }

    setSubmitting(true);
    try {
      const dateStr = getLocalDateString(dateObj);
      if (isEditing && id) {
        await meetingsApi.update(id, {
          title: title.trim(),
          description: description.trim() || null,
          date: dateStr,
          startTime,
          endTime,
          location: location.trim() || null,
          onlineLink: onlineLink.trim() || null,
          priority,
          departmentId,
          participantIds,
          ...(existing?.status === "POSTPONED"
            ? { status: "SCHEDULED", postponementReason: null }
            : {}),
        });
        await queryClient.invalidateQueries({ queryKey: ["meeting", id] });
        await queryClient.invalidateQueries({ queryKey: ["meetings"] });
        showToast("Meeting updated successfully.", "success");
        router.back();
      } else {
        const cleanAgenda = agendaItems
          .filter((a) => a.title.trim().length >= 2)
          .map((a) => ({
            title: a.title.trim(),
            presenter: a.presenter.trim() || null,
            durationMin: Number(a.durationMin) || 15,
          }));
        const created = await meetingsApi.create({
          title: title.trim(),
          description: description.trim() || null,
          date: dateStr,
          startTime,
          endTime,
          location: location.trim() || null,
          onlineLink: onlineLink.trim() || null,
          priority,
          departmentId,
          participantIds,
          agendaItems: cleanAgenda,
        });
        await queryClient.invalidateQueries({ queryKey: ["meetings"] });
        await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        showToast(`Scheduled ${created.code}`, "success");
        router.replace(`/(app)/meetings/${created.id}` as any);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to save meeting.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isEditing && loadingExisting) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  if (isEditing && (existingError || !existing)) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: "Edit Meeting" }} />
        <View style={styles.content}>
          <Card style={styles.card}>
            <Text style={styles.blockedTitle}>Unable to Load Meeting</Text>
            <Text style={styles.blockedBody}>
              {(existingError as Error)?.message ||
                "This meeting could not be loaded for editing."}
            </Text>
            <Button variant="secondary" fullWidth onPress={() => router.back()}>
              Go Back
            </Button>
          </Card>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Screen
        options={{
          title: isEditing
            ? existing?.status === "POSTPONED"
              ? "Reschedule Meeting"
              : "Edit Meeting"
            : "Schedule Meeting",
        }}
      />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {isEditBlocked && blockedInfo ? (
          <View style={styles.blockedBanner}>
            <Lock size={16} color={COLORS.warningText} />
            <View style={styles.flex}>
              <Text style={styles.blockedTitle}>{blockedInfo.title}</Text>
              <Text style={styles.blockedBody}>{blockedInfo.message}</Text>
            </View>
          </View>
        ) : null}

        <Card style={styles.card}>
          <Field label="Meeting Title" required>
            <Input
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Q4 Fleet Dispatch Review"
              editable={!formDisabled}
            />
          </Field>

          <Field label="Description">
            <Input
              value={description}
              onChangeText={setDescription}
              placeholder="Objectives and context..."
              multiline
              editable={!formDisabled}
            />
          </Field>

          <Field label="Department" required>
            <Pressable
              onPress={() => setDeptSheetOpen(true)}
              disabled={formDisabled}
              style={[styles.pickerBtn, formDisabled && styles.disabledControl]}
            >
              <Building2 size={16} color={COLORS.inkMuted} />
              <Text style={styles.pickerText}>
                {selectedDept ? `${selectedDept.name} (${selectedDept.code})` : "Select department..."}
              </Text>
            </Pressable>
          </Field>

          <Field label="Date" required>
            <Pressable
              onPress={() => setPickerMode("date")}
              disabled={formDisabled}
              style={[styles.pickerBtn, formDisabled && styles.disabledControl]}
            >
              <Calendar size={16} color={COLORS.brand} />
              <Text style={styles.pickerText}>{getLocalDateString(dateObj)}</Text>
            </Pressable>
          </Field>

          <View style={styles.row2}>
            <View style={styles.flex}>
              <Field label="Start Time" required>
                <Pressable
                  onPress={() => setPickerMode("start")}
                  disabled={formDisabled}
                  style={[styles.pickerBtn, formDisabled && styles.disabledControl]}
                >
                  <Clock size={16} color={COLORS.inkMuted} />
                  <Text style={styles.pickerText}>{startTime}</Text>
                </Pressable>
              </Field>
            </View>
            <View style={styles.flex}>
              <Field label="End Time" required>
                <Pressable
                  onPress={() => setPickerMode("end")}
                  disabled={formDisabled}
                  style={[styles.pickerBtn, formDisabled && styles.disabledControl]}
                >
                  <Clock size={16} color={COLORS.inkMuted} />
                  <Text style={styles.pickerText}>{endTime}</Text>
                </Pressable>
              </Field>
            </View>
          </View>

          <Field label="Priority">
            <View style={styles.priorityRow}>
              {PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setPriority(p)}
                    disabled={formDisabled}
                    style={[
                      styles.prioPill,
                      active && styles.prioPillActive,
                      formDisabled && styles.disabledControl,
                    ]}
                  >
                    <Text
                      style={[
                        styles.prioText,
                        active && styles.prioTextActive,
                      ]}
                    >
                      {p}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Field>

          <Field label="Location">
            <Input
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Addis Ababa HQ · Room B"
              editable={!formDisabled}
            />
          </Field>

          <Field label="Online Meeting Link">
            <Input
              value={onlineLink}
              onChangeText={setOnlineLink}
              placeholder="https://meet.google.com/..."
              autoCapitalize="none"
              editable={!formDisabled}
            />
          </Field>

          <Field label="Participants" required>
            <Pressable
              onPress={() => setUserSheetOpen(true)}
              disabled={formDisabled}
              style={[styles.pickerBtn, formDisabled && styles.disabledControl]}
            >
              <Users size={16} color={COLORS.brand} />
              <Text style={styles.pickerText}>
                {participantIds.length === 0
                  ? "Select invited participants..."
                  : `${participantIds.length} participant(s) selected`}
              </Text>
            </Pressable>
          </Field>
        </Card>

        {!isEditing ? (
          <Card style={styles.card}>
            <View style={styles.agendaHeader}>
              <Text style={styles.sectionTitle}>Initial Agenda Topics</Text>
              <Button
                variant="secondary"
                compact
                onPress={() =>
                  setAgendaItems((prev) => [
                    ...prev,
                    { title: "", presenter: "", durationMin: "15" },
                  ])
                }
                icon={<Plus size={14} color={COLORS.brand} />}
              >
                Add Topic
              </Button>
            </View>
            {agendaItems.map((item, idx) => (
              <View key={idx} style={styles.agendaDraftBox}>
                <View style={styles.agendaTop}>
                  <Text style={styles.agendaIdx}>Topic #{idx + 1}</Text>
                  {agendaItems.length > 1 ? (
                    <Pressable
                      onPress={() =>
                        setAgendaItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 size={15} color={COLORS.danger} />
                    </Pressable>
                  ) : null}
                </View>
                <Input
                  value={item.title}
                  onChangeText={(val) =>
                    setAgendaItems((prev) =>
                      prev.map((a, i) => (i === idx ? { ...a, title: val } : a))
                    )
                  }
                  placeholder="Agenda topic title"
                />
                <View style={styles.row2}>
                  <View style={styles.flex}>
                    <Input
                      value={item.presenter}
                      onChangeText={(val) =>
                        setAgendaItems((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, presenter: val } : a
                          )
                        )
                      }
                      placeholder="Presenter (optional)"
                    />
                  </View>
                  <View style={{ width: 90 }}>
                    <Input
                      value={item.durationMin}
                      onChangeText={(val) =>
                        setAgendaItems((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, durationMin: val } : a
                          )
                        )
                      }
                      placeholder="Min"
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <AlertCircle size={16} color={COLORS.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {isEditBlocked ? (
          <Button
            variant="secondary"
            fullWidth
            onPress={() => router.back()}
          >
            Go Back
          </Button>
        ) : (
          <Button
            variant="primary"
            fullWidth
            loading={submitting}
            onPress={handleSubmit}
          >
            {isEditing ? "Save Meeting Changes" : "Schedule Meeting"}
          </Button>
        )}
      </ScrollView>

      {pickerMode && Platform.OS !== "web" ? (
        <DateTimePicker
          value={
            pickerMode === "date"
              ? dateObj
              : (() => {
                  const [h, m] = (
                    pickerMode === "start" ? startTime : endTime
                  )
                    .split(":")
                    .map(Number);
                  const d = new Date();
                  d.setHours(h || 9, m || 0, 0, 0);
                  return d;
                })()
          }
          mode={pickerMode === "date" ? "date" : "time"}
          is24Hour
          onChange={(_evt, selected) => {
            const currentMode = pickerMode;
            setPickerMode(null);
            if (!selected) return;
            if (currentMode === "date") {
              setDateObj(selected);
            } else if (currentMode === "start") {
              setStartTime(
                formatTimeHHmm(selected.getHours(), selected.getMinutes())
              );
            } else {
              setEndTime(
                formatTimeHHmm(selected.getHours(), selected.getMinutes())
              );
            }
          }}
        />
      ) : null}

      <ModalSheet
        open={Boolean(pickerMode) && Platform.OS === "web"}
        onClose={() => setPickerMode(null)}
        title={
          pickerMode === "date"
            ? "Set Meeting Date (YYYY-MM-DD)"
            : pickerMode === "start"
              ? "Set Start Time (HH:MM)"
              : "Set End Time (HH:MM)"
        }
        footer={
          <Button variant="primary" fullWidth onPress={() => setPickerMode(null)}>
            Done
          </Button>
        }
      >
        {pickerMode === "date" ? (
          <Field label="Date (YYYY-MM-DD)">
            <Input
              value={getLocalDateString(dateObj)}
              onChangeText={(txt) => {
                const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt.trim());
                if (match) {
                  setDateObj(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
                }
              }}
              placeholder="2026-12-01"
            />
          </Field>
        ) : (
          <Field label="Time (24h HH:mm)">
            <Input
              value={pickerMode === "start" ? startTime : endTime}
              onChangeText={(txt) => {
                if (pickerMode === "start") setStartTime(txt);
                else setEndTime(txt);
              }}
              placeholder="09:00"
            />
          </Field>
        )}
      </ModalSheet>

      <ModalSheet
        open={deptSheetOpen}
        onClose={() => setDeptSheetOpen(false)}
        title="Select Department"
      >
        {departments.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => {
              setDepartmentId(d.id);
              setDeptSheetOpen(false);
            }}
            style={[
              styles.deptItem,
              departmentId === d.id && styles.deptItemActive,
            ]}
          >
            <Text style={styles.deptName}>{d.name}</Text>
            <Text style={styles.deptCode}>{d.code}</Text>
          </Pressable>
        ))}
      </ModalSheet>

      <SearchableUserSheet
        open={userSheetOpen}
        onClose={() => setUserSheetOpen(false)}
        users={users}
        mode="multi"
        selectedIds={participantIds}
        onConfirm={setParticipantIds}
        title="Invite Participants"
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  card: { padding: SPACING.lg, gap: SPACING.md },
  row2: { flexDirection: "row", gap: SPACING.md },
  pickerBtn: {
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
  pickerText: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.ink, flex: 1 },
  priorityRow: { flexDirection: "row", gap: 8 },
  prioPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    backgroundColor: COLORS.surface,
  },
  prioPillActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  prioText: { fontFamily: FONTS.medium, fontSize: 11.5, color: COLORS.inkBody },
  prioTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
  agendaHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  agendaDraftBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.canvas,
    padding: SPACING.md,
    gap: 8,
  },
  agendaTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  agendaIdx: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.inkSecondary },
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
  deptItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deptItemActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  deptName: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.ink },
  deptCode: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkMuted },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  blockedTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.warningText,
  },
  blockedBody: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.warningText,
    lineHeight: 18,
    marginTop: 2,
  },
  disabledControl: {
    opacity: 0.55,
    backgroundColor: COLORS.surfaceSubtle,
  },
});
