import { Router } from "express";
import { requireAuth, requirePermission } from "../../middleware/auth";
import * as notificationsController from "./notifications.controller";

const router = Router();
router.use(requireAuth);

// Admin notification audit trail
router.get("/admin-notifications", requirePermission("users:approve"), notificationsController.getAdminNotifications);
router.delete("/admin-notifications/clear-processed", requirePermission("users:approve"), notificationsController.clearProcessedAdminNotifications);
router.delete("/admin-notifications/:id", requirePermission("users:approve"), notificationsController.deleteAdminNotification);

// Diagnostic test email
router.get("/email-status", notificationsController.getEmailStatus);
router.post("/test-email", notificationsController.sendTestEmail);

// User notifications
router.get("/", notificationsController.getUserNotifications);
router.get("/unread-count", notificationsController.getUnreadCount);
router.patch("/read-all", notificationsController.markAllAsRead);
router.patch("/:id/read", notificationsController.markAsRead);
router.delete("/", notificationsController.clearReadNotifications);
router.delete("/:id", notificationsController.deleteNotification);

export default router;

