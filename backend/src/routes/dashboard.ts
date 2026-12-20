import { Router } from 'express';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { handle } from '../utils/crud.js';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

const DAY = 86_400_000;
const OPEN: OrderStatus[] = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELAYED'];
// tz is the browser's Date.getTimezoneOffset(), so "today" means the user's day
const query = z.object({ tz: z.coerce.number().int().min(-840).max(840).default(0) });

dashboardRouter.get('/', handle(async (req) => {
  const { tz } = query.parse(req.query);
  const { organizationId } = req.user!;
  const localDay = (date: Date) => new Date(date.getTime() - tz * 60_000).toISOString().slice(0, 10);
  const now = new Date();
  const startOfToday = new Date(Date.parse(`${localDay(now)}T00:00:00Z`) + tz * 60_000);
  const weekStart = new Date(startOfToday.getTime() - 6 * DAY);

  const [vehicles, statuses, priorities, delayed, delivered, failed, recentOrders, drivers] =
    await Promise.all([
      prisma.vehicle.findMany({ where: { organizationId, isActive: true }, select: { status: true } }),
      prisma.order.groupBy({ by: ['status'], where: { organizationId }, _count: { _all: true } }),
      prisma.order.groupBy({ by: ['priority'], where: { organizationId }, _count: { _all: true } }),
      prisma.order.count({ where: { organizationId, status: { in: OPEN }, scheduledAt: { lt: now } } }),
      prisma.order.findMany({
        where: { organizationId, status: 'DELIVERED', deliveredAt: { not: null } },
        select: { deliveredAt: true, scheduledAt: true },
      }),
      prisma.order.findMany({
        where: { organizationId, status: 'FAILED', updatedAt: { gte: weekStart } },
        select: { updatedAt: true },
      }),
      prisma.order.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, orderNumber: true, customerName: true, status: true, priority: true, scheduledAt: true },
      }),
      prisma.driver.findMany({
        where: { organizationId, isActive: true },
        orderBy: { totalDeliveries: 'desc' },
        take: 5,
        select: { id: true, firstName: true, lastName: true, rating: true, totalDeliveries: true, onTimeDeliveries: true },
      }),
    ]);

  const count = (...wanted: OrderStatus[]) =>
    statuses.filter((s) => wanted.includes(s.status)).reduce((sum, s) => sum + s._count._all, 0);
  const volume = Array.from({ length: 7 }, (_, i) => {
    const date = localDay(new Date(weekStart.getTime() + i * DAY));
    return {
      date,
      delivered: delivered.filter((o) => localDay(o.deliveredAt!) === date).length,
      failed: failed.filter((o) => localDay(o.updatedAt) === date).length,
    };
  });
  const scheduled = delivered.filter((o) => o.scheduledAt);
  const onTime = scheduled.filter((o) => o.deliveredAt! <= o.scheduledAt!).length;

  return {
    kpis: {
      activeVehicles: vehicles.filter((v) => v.status !== 'IN_MAINTENANCE').length,
      totalVehicles: vehicles.length,
      pendingOrders: count('PENDING'),
      inProgress: count('ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELAYED'),
      completedToday: delivered.filter((o) => o.deliveredAt! >= startOfToday).length,
      delayed,
    },
    onTimeRate: scheduled.length ? Math.round((onTime / scheduled.length) * 100) : null,
    volume,
    byStatus: statuses.map((s) => ({ name: s.status, count: s._count._all })),
    byPriority: priorities.map((p) => ({ name: p.priority, count: p._count._all })),
    recentOrders,
    topDrivers: drivers,
  };
}));
