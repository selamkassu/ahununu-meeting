import { api } from "./client";
import type {
  AgendaItem,
  AgendaOverviewItem,
  AgendaStatus,
  Decision,
  DecisionOverviewItem,
  DecisionStatus,
  DocumentItem,
  MeetingDetail,
  MeetingDocument,
  MeetingListItem,
  MeetingMinutes,
  MeetingParticipant,
  MeetingStatus,
  MinutesOverviewItem,
  ParticipantSignature,
  Priority,
} from "../types";

export const meetingsApi = {
  list: (params?: { status?: string; departmentId?: string; q?: string }) => {
    const query = new URLSearchParams();
    if (params?.status && params.status !== "FORCE_APPROVED") query.set("status", params.status);
    if (params?.departmentId) query.set("departmentId", params.departmentId);
    if (params?.q?.trim()) query.set("q", params.q.trim());
    const qs = query.toString();
    return api.get<MeetingListItem[]>(`/meetings${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) => api.get<MeetingDetail>(`/meetings/${id}`),

  create: (payload: {
    title: string;
    description?: string | null;
    date: string;
    startTime: string;
    endTime: string;
    location?: string | null;
    onlineLink?: string | null;
    priority: Priority;
    departmentId: string;
    participantIds: string[];
    agendaItems?: {
      title: string;
      description?: string | null;
      presenter?: string | null;
      durationMin?: number;
    }[];
  }) => api.post<MeetingDetail>("/meetings", payload),

  update: (
    id: string,
    payload: Partial<{
      title: string;
      description: string | null;
      date: string;
      startTime: string;
      endTime: string;
      location: string | null;
      onlineLink: string | null;
      priority: Priority;
      status: MeetingStatus;
      postponementReason: string | null;
      departmentId: string;
      participantIds: string[];
    }>
  ) => api.put<MeetingDetail>(`/meetings/${id}`, payload),

  remove: (id: string) => api.delete<void>(`/meetings/${id}`),

  complete: (id: string) => api.post<MeetingDetail>(`/meetings/${id}/complete`, {}),

  // Participants & Attendance
  addParticipants: (id: string, userIds: string[]) =>
    api.post<MeetingDetail>(`/meetings/${id}/participants`, { userIds }),

  removeParticipant: (id: string, participantId: string) =>
    api.delete<MeetingDetail>(`/meetings/${id}/participants/${participantId}`),

  respondToInvitation: (
    id: string,
    payload: { status: "ACCEPTED" | "REJECTED" | "DECLINED" | "INVITED"; rejectionReason?: string | null }
  ) => api.patch<MeetingDetail>(`/meetings/${id}/invitation`, payload),

  updateParticipantInvitation: (
    id: string,
    participantId: string,
    payload: { status: "ACCEPTED" | "REJECTED" | "DECLINED" | "INVITED"; rejectionReason?: string | null }
  ) => api.patch<MeetingDetail>(`/meetings/${id}/participants/${participantId}/invitation`, payload),

  updateAttendance: (id: string, participantId: string, participated: boolean) =>
    api.patch<MeetingParticipant | MeetingDetail>(
      `/meetings/${id}/participants/${participantId}/attendance`,
      { participated }
    ),

  finalizeAttendance: (
    id: string,
    records?: { participantId: string; status: "ATTENDED" | "NOT ATTENDED" }[]
  ) => api.post<MeetingDetail>(`/meetings/${id}/attendance/finalize`, records ? { records } : {}),

  reopenAttendance: (id: string) =>
    api.post<MeetingDetail>(`/meetings/${id}/attendance/reopen`, {}),

  // Workflow & Digital Signatures
  requestSignatures: (id: string) =>
    api.post<MeetingDetail>(`/meetings/${id}/request-signatures`, {}),

  participantSign: (id: string, signature: string) =>
    api.post<MeetingDetail>(`/meetings/${id}/participant-sign`, { signature }),

  getSignatures: (id: string) =>
    api.get<ParticipantSignature[]>(`/meetings/${id}/signatures`),

  approve: (
    id: string,
    payload: { signature: string; forceApprove?: boolean; forceReason?: string }
  ) => api.post<MeetingDetail>(`/meetings/${id}/approve`, payload),

  unlock: (id: string, payload: { targetStatus: string; reason: string }) =>
    api.post<MeetingDetail>(`/meetings/${id}/unlock`, payload),

  // Agenda
  getUpcomingAgendaOverview: () =>
    api.get<AgendaOverviewItem[]>("/meetings/agenda-overview/upcoming"),

  createAgendaItem: (
    meetingId: string,
    payload: { title: string; description?: string | null; presenter?: string | null; durationMin?: number }
  ) => api.post<AgendaItem>(`/meetings/${meetingId}/agenda`, payload),

  updateAgendaItem: (
    agendaId: string,
    payload: Partial<{
      title: string;
      description: string | null;
      presenter: string | null;
      durationMin: number;
      status: AgendaStatus;
      order: number;
    }>
  ) => api.put<AgendaItem>(`/meetings/agenda/${agendaId}`, payload),

  deleteAgendaItem: (agendaId: string) =>
    api.delete<void>(`/meetings/agenda/${agendaId}`),

  // Minutes
  getRecentMinutesOverview: () =>
    api.get<MinutesOverviewItem[]>("/meetings/minutes-overview/recent"),

  upsertMinutesSummary: (meetingId: string, content: string) =>
    api.put<MeetingMinutes>(`/meetings/${meetingId}/minutes/summary`, { content }),

  upsertAttendeeMinutes: (
    meetingId: string,
    userId: string,
    content: string,
    attendeeName?: string
  ) =>
    api.put<MeetingMinutes>(`/meetings/${meetingId}/minutes/attendee/${userId}`, {
      content,
      attendeeName,
    }),

  clearAttendeeMinutes: (meetingId: string, userId: string) =>
    api.delete<{ ok: boolean }>(`/meetings/${meetingId}/minutes/attendee/${userId}`),

  // Decisions
  getAllDecisionsOverview: (status?: string) =>
    api.get<DecisionOverviewItem[]>(
      `/meetings/decisions-overview/all${status ? `?status=${encodeURIComponent(status)}` : ""}`
    ),

  createDecision: (meetingId: string, payload: { title: string; description?: string }) =>
    api.post<Decision>(`/meetings/${meetingId}/decisions`, payload),

  updateDecision: (
    decisionId: string,
    payload: Partial<{ title: string; description: string | null; status: DecisionStatus }>
  ) => api.put<Decision>(`/meetings/decisions/${decisionId}`, payload),

  deleteDecision: (decisionId: string) =>
    api.delete<{ ok: boolean }>(`/meetings/decisions/${decisionId}`),

  // Documents
  getAllDocumentsOverview: () =>
    api.get<DocumentItem[]>("/meetings/documents-overview/all"),

  uploadDocument: (meetingId: string, formData: FormData) =>
    api.post<MeetingDocument>(`/meetings/${meetingId}/documents`, formData, { timeoutMs: 120_000 }),

  deleteDocument: (meetingId: string, documentId: string) =>
    api.delete<void>(`/meetings/${meetingId}/documents/${documentId}`),

  deleteDocumentGlobal: (documentId: string) =>
    api.delete<void>(`/meetings/documents/${documentId}`),
};
