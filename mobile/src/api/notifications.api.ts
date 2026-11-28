import { api } from "./client";
import type { AdminNotificationItem, EmailStatus, Notification } from "../types";

export const notificationsApi = {
  list: () => api.get<Notification[]>("/notifications"),
  getUnreadCount: () => api.get<{ count: number }>("/notifications/unread-count"),
  markAllRead: () => api.patch<{ count?: number }>("/notifications/read-all"),
  markAsRead: (id: string) => api.patch<Notification>(`/notifications/${id}/read`),
  clearRead: () => api.delete<{ count?: number }>("/notifications"),
  remove: (id: string) => api.delete<void>(`/notifications/${id}`),

  // Admin notification audit trail
  getAdminNotifications: () =>
    api.get<AdminNotificationItem[]>("/notifications/admin-notifications"),
  clearProcessedAdminNotifications: () =>
    api.delete<{ ok?: boolean }>("/notifications/admin-notifications/clear-processed"),
  deleteAdminNotification: (id: string) =>
    api.delete<void>(`/notifications/admin-notifications/${id}`),

  // Email diagnostics
  getEmailStatus: () => api.get<EmailStatus>("/notifications/email-status"),
  sendTestEmail: (toEmail: string) =>
    api.post<{ ok: boolean; message: string }>("/notifications/test-email", { toEmail }),
};
