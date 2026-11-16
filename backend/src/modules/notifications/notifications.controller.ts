import { Response } from "express";
import { AuthedRequest } from "../../middleware/auth";
import * as notificationsService from "./notifications.service";

export async function getAdminNotifications(_req: AuthedRequest, res: Response) {
  try {
    const list = await notificationsService.getAdminNotificationsList(50);
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to fetch admin notifications." });
  }
}

export async function clearProcessedAdminNotifications(_req: AuthedRequest, res: Response) {
  try {
    await notificationsService.clearProcessedAdminNotificationsList();
    res.json({ ok: true, message: "Cleared all processed admin notifications." });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to clear processed admin notifications." });
  }
}

export async function deleteAdminNotification(req: AuthedRequest, res: Response) {
  try {
    await notificationsService.deleteAdminNotificationItem(req.params.id);
    res.json({ ok: true, message: "Notification deleted." });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to delete notification." });
  }
}

export async function getEmailStatus(_req: AuthedRequest, res: Response) {
  try {
    const status = notificationsService.getEmailStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to determine email service status." });
  }
}

export async function sendTestEmail(req: AuthedRequest, res: Response) {
  try {
    const { result, status, toEmail } = await notificationsService.testEmail(
      req.body?.toEmail,
      req.user!.userId
    );

    if (!result.success) {
      return res.status(502).json({
        ok: false,
        error: result.error || "Failed to deliver test email.",
        provider: result.provider,
        status,
      });
    }

    return res.json({
      ok: true,
      message: `Test email successfully delivered to ${toEmail}!`,
      provider: result.provider,
      messageId: result.messageId,
      status,
    });
  } catch (err: any) {
    return res.status(err.statusCode || 500).json({
      ok: false,
      error: err?.message || "Internal server error while dispatching test email.",
    });
  }
}

export async function getUserNotifications(req: AuthedRequest, res: Response) {
  try {
    const notifications = await notificationsService.getUserNotifications(req.user!.userId);
    res.json(notifications);
  } catch {
    res.status(500).json({ error: "Failed to fetch notifications." });
  }
}

export async function getUnreadCount(req: AuthedRequest, res: Response) {
  try {
    const count = await notificationsService.getUnreadCount(req.user!.userId);
    res.json({ count });
  } catch {
    res.status(500).json({ error: "Failed to fetch unread count." });
  }
}

export async function markAllAsRead(req: AuthedRequest, res: Response) {
  try {
    await notificationsService.markAllNotificationsAsRead(req.user!.userId);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to mark all notifications as read." });
  }
}

export async function markAsRead(req: AuthedRequest, res: Response) {
  try {
    const updated = await notificationsService.markNotificationAsRead(req.params.id, req.user!.userId);
    res.json(updated);
  } catch (err: any) {
    res.status(err.statusCode || 404).json({ error: err.message || "Notification not found." });
  }
}

export async function clearReadNotifications(req: AuthedRequest, res: Response) {
  try {
    await notificationsService.clearReadNotifications(req.user!.userId);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to clear notifications." });
  }
}

export async function deleteNotification(req: AuthedRequest, res: Response) {
  try {
    await notificationsService.deleteNotification(req.params.id, req.user!.userId);
    res.status(204).send();
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to delete notification." });
  }
}

