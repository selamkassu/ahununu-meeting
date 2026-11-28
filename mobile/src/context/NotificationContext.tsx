import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import { adminApi } from "../api/admin.api";
import { notificationsApi } from "../api/notifications.api";
import {
  configureNotificationHandler,
  ensureNotificationPermissions,
  showLocalNotification,
} from "../lib/notifications";
import type { Notification } from "../types";
import { useAuth } from "./AuthContext";

interface NotificationContextValue {
  notifications: Notification[];
  unreadCount: number;
  pendingApprovalsCount: number;
  setPendingApprovalsCount: React.Dispatch<React.SetStateAction<number>>;
  refreshPendingApprovals: () => Promise<void>;
  loading: boolean;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  clearRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined
);

const POLL_INTERVAL_MS = 30_000;

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, hasPermission } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initialFetchDoneRef = useRef(false);
  const appStateRef = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus) || "active"
  );

  const canApproveUsers = hasPermission("users:approve");
  const canViewNotifications = hasPermission("notifications:view");

  useEffect(() => {
    configureNotificationHandler();
  }, []);

  useEffect(() => {
    if (user && canViewNotifications) {
      ensureNotificationPermissions().catch(() => {});
    }
  }, [user, canViewNotifications]);

  const fetchNotifications = useCallback(async () => {
    if (!user || !canViewNotifications) return;
    try {
      const raw = await notificationsApi.list();
      const data = Array.isArray(raw) ? raw : [];
      setNotifications(data);

      // Fire local notification banners only for newly arrived unread items after initial load
      if (initialFetchDoneRef.current) {
        for (const n of data) {
          if (!n.isRead && !seenIdsRef.current.has(n.id)) {
            showLocalNotification({
              title: n.title,
              body: n.message,
              data: { notificationId: n.id, link: n.link, meetingId: n.meetingId },
            }).catch(() => {});
          }
        }
      }
      initialFetchDoneRef.current = true;
      seenIdsRef.current = new Set(data.map((n) => n.id));
    } catch {
      // Silently ignore polling errors to preserve UX
    }
  }, [user, canViewNotifications]);

  const refreshPendingApprovals = useCallback(async () => {
    if (!user || !canApproveUsers) {
      setPendingApprovalsCount(0);
      return;
    }
    try {
      const res = await adminApi.getPendingApprovalsCount();
      if (typeof res?.count === "number") {
        setPendingApprovalsCount(res.count);
      }
    } catch {
      // silently fail
    }
  }, [user, canApproveUsers]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([fetchNotifications(), refreshPendingApprovals()]);
    } finally {
      setLoading(false);
    }
  }, [fetchNotifications, refreshPendingApprovals]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setPendingApprovalsCount(0);
      seenIdsRef.current = new Set();
      initialFetchDoneRef.current = false;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    fetchNotifications();
    refreshPendingApprovals();

    const startPolling = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        if (appStateRef.current === "active") {
          fetchNotifications();
          refreshPendingApprovals();
        }
      }, POLL_INTERVAL_MS);
    };

    startPolling();

    const sub = AppState.addEventListener("change", (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev !== "active" && nextState === "active") {
        fetchNotifications();
        refreshPendingApprovals();
        startPolling();
      } else if (nextState !== "active" && timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    });

    return () => {
      sub.remove();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [user, fetchNotifications, refreshPendingApprovals]);

  const markRead = useCallback(async (id: string) => {
    try {
      await notificationsApi.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch {
      // ignore
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  }, []);

  const clearRead = useCallback(async () => {
    try {
      await notificationsApi.clearRead();
      setNotifications((prev) => prev.filter((n) => !n.isRead));
    } catch {
      // ignore
    }
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    try {
      await notificationsApi.remove(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      // ignore
    }
  }, []);

  const unreadCount = useMemo(
    () =>
      Array.isArray(notifications)
        ? notifications.filter((n) => !n.isRead).length
        : 0,
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      pendingApprovalsCount,
      setPendingApprovalsCount,
      refreshPendingApprovals,
      loading,
      markRead,
      markAllRead,
      clearRead,
      deleteNotification,
      refresh,
    }),
    [
      notifications,
      unreadCount,
      pendingApprovalsCount,
      refreshPendingApprovals,
      loading,
      markRead,
      markAllRead,
      clearRead,
      deleteNotification,
      refresh,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return ctx;
}
