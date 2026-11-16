import { prisma } from "../../lib/prisma";
import {
  getAdminNotifications,
  deleteAdminNotification,
  clearProcessedAdminNotifications,
} from "../../lib/adminNotifications";
import {
  getEmailProviderStatus,
  sendDiagnosticTestEmail,
} from "../../utils/email";

export async function getAdminNotificationsList(limit = 50) {
  return getAdminNotifications(limit);
}

export async function clearProcessedAdminNotificationsList() {
  return clearProcessedAdminNotifications();
}

export async function deleteAdminNotificationItem(id: string) {
  return deleteAdminNotification(id);
}

export function getEmailStatus() {
  return getEmailProviderStatus();
}

export async function testEmail(toEmailCandidate: string | undefined, currentUserId: string) {
  let toEmail = toEmailCandidate?.trim();

  if (!toEmail) {
    const user = await prisma.user.findUnique({
      where: { id: currentUserId },
      select: { email: true },
    });
    toEmail = user?.email;
  }

  if (!toEmail) {
    const error: any = new Error("No recipient email address provided.");
    error.statusCode = 400;
    throw error;
  }

  if (!toEmail.includes("@") || !toEmail.includes(".")) {
    const error: any = new Error("Please provide a valid recipient email address.");
    error.statusCode = 400;
    throw error;
  }

  const result = await sendDiagnosticTestEmail(toEmail);
  const status = getEmailProviderStatus();

  return { result, status, toEmail };
}

export async function getUserNotifications(userId: string) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      userId: true,
      type: true,
      title: true,
      message: true,
      link: true,
      isRead: true,
      meetingId: true,
      createdAt: true,
    },
  });
}

export async function getUnreadCount(userId: string) {
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

export async function markAllNotificationsAsRead(userId: string) {
  return prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
}

export async function markNotificationAsRead(id: string, userId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });

  if (!existing) {
    const error: any = new Error("Notification not found.");
    error.statusCode = 404;
    throw error;
  }

  if (existing.userId !== userId) {
    const error: any = new Error("You can only mark your own notifications as read.");
    error.statusCode = 403;
    throw error;
  }

  return prisma.notification.update({
    where: { id },
    data: { isRead: true },
  });
}

export async function clearReadNotifications(userId: string) {
  return prisma.notification.deleteMany({
    where: { userId, isRead: true },
  });
}

export async function deleteNotification(id: string, userId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });

  if (!existing) {
    const error: any = new Error("Notification not found.");
    error.statusCode = 404;
    throw error;
  }

  if (existing.userId !== userId) {
    const error: any = new Error("You can only delete your own notifications.");
    error.statusCode = 403;
    throw error;
  }

  await prisma.notification.delete({ where: { id } });
}

