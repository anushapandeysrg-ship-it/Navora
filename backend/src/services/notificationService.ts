// Notifications are organization-wide; every query is scoped by organizationId.
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

export async function listNotifications(organizationId: string, category?: string, unreadOnly = false) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { organizationId, category, ...(unreadOnly && { isRead: false }) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.notification.count({ where: { organizationId, isRead: false } }),
  ]);
  return { items, unreadCount };
}

export async function setNotificationRead(organizationId: string, id: string, isRead: boolean) {
  const { count } = await prisma.notification.updateMany({
    where: { id, organizationId },
    data: { isRead },
  });
  if (count === 0) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }
  return { id, isRead };
}

export async function markAllNotificationsRead(organizationId: string) {
  const { count } = await prisma.notification.updateMany({
    where: { organizationId, isRead: false },
    data: { isRead: true },
  });
  return { updated: count };
}
