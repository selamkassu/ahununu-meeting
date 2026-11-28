import { api } from "./client";
import type { ActionItem, ActionItemStatus, Priority } from "../types";

export const actionItemsApi = {
  list: (params?: {
    mine?: boolean;
    overdue?: boolean;
    status?: string;
    departmentId?: string;
    priority?: string;
    assignedToId?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.mine) query.set("mine", "true");
    if (params?.overdue) query.set("overdue", "true");
    if (params?.status) query.set("status", params.status);
    if (params?.departmentId) query.set("departmentId", params.departmentId);
    if (params?.priority) query.set("priority", params.priority);
    if (params?.assignedToId) query.set("assignedToId", params.assignedToId);
    const qs = query.toString();
    return api.get<ActionItem[]>(`/action-items${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) => api.get<ActionItem>(`/action-items/${id}`),

  create: (payload: {
    meetingId: string;
    decisionId?: string;
    title: string;
    description?: string | null;
    assignedToId?: string;
    assigneeIds?: string[];
    departmentId?: string;
    priority?: Priority;
    deadline: string;
    assignmentMode?: "SHARED" | "INDIVIDUAL";
  }) => api.post<ActionItem>("/action-items", payload),

  batchCreate: (payload: {
    meetingId: string;
    items: {
      title: string;
      description?: string | null;
      assigneeIds: string[];
      deadline: string;
      priority?: Priority;
      decisionId?: string;
      assignmentMode?: "SHARED" | "INDIVIDUAL";
    }[];
  }) => api.post<ActionItem[]>("/action-items/batch", payload),

  update: (
    id: string,
    payload: Partial<{
      status: ActionItemStatus;
      progressPercent: number;
      priority: Priority;
      deadline: string;
      title: string;
      description: string | null;
      assignedToId: string;
      assigneeIds: string[];
    }>
  ) => api.put<ActionItem>(`/action-items/${id}`, payload),

  remove: (id: string) => api.delete<void>(`/action-items/${id}`),
};
