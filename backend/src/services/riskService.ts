// Delivery risk: gathers the data, scores every open order with the pure engine,
// keeps a history, and raises de-duplicated notifications.
import { OrderStatus } from '@prisma/client';
import { prisma } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { distanceKm, Point } from '../utils/geo.js';
import { AppError } from '../middleware/errorHandler.js';
import { eligible, rank } from './dispatchService.js';
import { progressOf } from './fleetService.js';
import { estimateMinutes } from './matching.js';
import { notify } from './notify.js';
import { assessRisk, atLeast, LEVELS, RiskLevel, RiskResult } from './riskEngine.js';

const OPEN: OrderStatus[] = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELAYED'];
/** A new history row is written when the level changes or the score moves this much */
export const HISTORY_SCORE_STEP = 5;

export interface OrderRisk extends RiskResult {
  orderId: string;
  orderNumber: string;
  customerName: string;
  status: string;
  priority: string;
  deadline: Date | null;
  driver: string | null;
  plateNumber: string | null;
}

const toVehicle = (v: { status: string; capacityKg: number; maintenanceDueAt: Date | null }) => ({
  inMaintenance: v.status === 'IN_MAINTENANCE', capacityKg: v.capacityKg, maintenanceDueAt: v.maintenanceDueAt,
});

/** Scores every open order of the organization from live data. Writes nothing. */
export async function assessOrganization(organizationId: string, only?: string): Promise<OrderRisk[]> {
  const now = Date.now();
  const [org, orders, pool] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { simulationPausedAt: true } }),
    prisma.order.findMany({
      where: { organizationId, status: { in: OPEN } },
      include: { dispatch: { include: { route: true, driver: true, vehicle: true } } },
    }),
    eligible(organizationId),
  ]);
  const pendingOrders = orders.filter((o) => o.status === 'PENDING').length;
  // In a delivery batch one dispatch holds the route for all of its orders
  const batchIds = [...new Set(orders.flatMap((o) => (o.dispatch?.batchId ? [o.dispatch.batchId] : [])))];
  const leads = batchIds.length
    ? await prisma.dispatch.findMany({ where: { batchId: { in: batchIds }, status: 'ACTIVE', route: { isNot: null } }, include: { route: true } })
    : [];

  return orders
    .filter((o) => !only || o.id === only)
    .map((order) => {
      const direct = distanceKm([order.pickupLongitude, order.pickupLatitude] as Point, [order.deliveryLongitude, order.deliveryLatitude] as Point);
      const dispatch = order.dispatch?.status === 'ACTIVE' ? order.dispatch : null;
      const leadRoute = dispatch?.batchId && !dispatch.route ? leads.find((l) => l.batchId === dispatch.batchId)?.route ?? null : null;
      const route = dispatch?.route ?? leadRoute;
      let input;
      let driverName: string | null = null;
      let plate: string | null = null;

      if (dispatch && route) {
        const progress = route.startedAt
          ? progressOf(route.startedAt, route.durationMin ?? 1, org.simulationPausedAt?.getTime() ?? now)
          : 0;
        const total = route.durationMin ?? estimateMinutes(direct);
        // For an order in a batch only the part of the trip up to its own delivery counts
        const stopAt = (route.geometryJson as { stops?: { orderId: string; type: string; fraction: number }[] } | null)?.stops?.find((s) => s.orderId === order.id && s.type === 'DELIVERY')?.fraction ?? 1;
        const geometry = route.geometryJson as { straight?: boolean } | null;
        driverName = `${dispatch.driver.firstName} ${dispatch.driver.lastName}`;
        plate = dispatch.vehicle.plateNumber;
        input = {
          remainingMin: Math.max(0, stopAt - progress) * total, tripMin: total * stopAt, remainingKm: Math.max(0, stopAt - progress) * (route.distanceKm ?? direct),
          eligibleDrivers: 0,
          driverOnTimeRate: dispatch.driver.totalDeliveries > 0 ? dispatch.driver.onTimeDeliveries / dispatch.driver.totalDeliveries : null,
          vehicle: toVehicle(dispatch.vehicle), routeEstimated: !!geometry?.straight,
        };
      } else {
        // Waiting: judge it by the best driver who could take it right now
        const ranked = rank(order as Parameters<typeof rank>[0], pool);
        const best = ranked[0] ?? null;
        const vehicle = best ? pool.vehicles.find((v) => v.id === best.vehicleId) ?? null : null;
        driverName = best?.name ?? null;
        plate = best?.plateNumber ?? null;
        input = {
          remainingMin: best ? (best.etaToPickupMin ?? estimateMinutes(15)) + estimateMinutes(direct) : null,
          tripMin: estimateMinutes(direct),
          remainingKm: (best?.distanceKm ?? 0) + direct,
          eligibleDrivers: ranked.length,
          driverOnTimeRate: best ? best.onTimeRate / 100 : null,
          vehicle: vehicle && toVehicle(vehicle), routeEstimated: true,
        };
      }

      const result = assessRisk({
        now, status: order.status, priority: order.priority, fragile: order.fragile, weightKg: order.weightKg,
        deadline: order.scheduledAt, assigned: !!dispatch, pickedUp: !!order.pickedUpAt || order.status === 'IN_TRANSIT',
        pendingOrders, idleDrivers: pool.drivers.length, ...input,
      });
      return {
        ...result, orderId: order.id, orderNumber: order.orderNumber, customerName: order.customerName,
        status: order.status, priority: order.priority, deadline: order.scheduledAt, driver: driverName, plateNumber: plate,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export async function getOrderRisk(organizationId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, organizationId }, select: { id: true, status: true } });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  const [current] = await assessOrganization(organizationId, orderId);
  const history = await prisma.deliveryRiskAssessment.findMany({
    where: { organizationId, orderId }, orderBy: { assessedAt: 'desc' }, take: 30,
    select: { score: true, level: true, assessedAt: true, reasons: true },
  });
  return { current: current ?? null, closed: !current, history: history.reverse() };
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Counts per level, the top risks, and a daily trend built from the stored history. */
export async function getRiskSummary(organizationId: string, days = 7) {
  const risks = await assessOrganization(organizationId);
  const counts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 } as Record<RiskLevel, number>;
  for (const r of risks) counts[r.level]++;

  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await prisma.deliveryRiskAssessment.findMany({
    where: { organizationId, assessedAt: { gte: since } }, orderBy: { assessedAt: 'asc' },
    select: { orderId: true, level: true, assessedAt: true },
  });
  // The last level each order had on each day
  const perDay = new Map<string, Map<string, string>>();
  for (const row of rows) {
    const key = dayKey(row.assessedAt);
    if (!perDay.has(key)) perDay.set(key, new Map());
    perDay.get(key)!.set(row.orderId, row.level);
  }
  const trend = Array.from({ length: days }, (_, n) => {
    const key = dayKey(new Date(Date.now() - (days - 1 - n) * 86_400_000));
    const day = { date: key, LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 } as Record<string, number | string>;
    for (const level of perDay.get(key)?.values() ?? []) day[level] = (day[level] as number) + 1;
    return day;
  });

  return {
    total: risks.length, counts,
    averageScore: risks.length ? Math.round(risks.reduce((s, r) => s + r.score, 0) / risks.length) : 0,
    top: risks.slice(0, 5), trend,
  };
}

export async function getRiskSettings(organizationId: string) {
  const o = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  return { intervalMin: o.riskIntervalMin, notifyLevel: o.riskNotifyLevel as RiskLevel, lastRunAt: o.riskLastRunAt };
}

export async function updateRiskSettings(organizationId: string, userId: string, input: { intervalMin?: number; notifyLevel?: RiskLevel }) {
  const before = await getRiskSettings(organizationId);
  await prisma.organization.update({
    where: { id: organizationId },
    data: { riskIntervalMin: input.intervalMin, riskNotifyLevel: input.notifyLevel },
  });
  await prisma.auditLog.create({
    data: { organizationId, userId, action: 'UPDATE', entityType: 'RiskSettings', entityId: organizationId, oldData: before as object, newData: input },
  });
  return getRiskSettings(organizationId);
}

/**
 * Assesses the organization once: stores history when something changed and raises one
 * notification per order and level (never repeated while the order stays at that level).
 */
export async function runRiskCheck(organizationId: string) {
  const settings = await getRiskSettings(organizationId);
  const risks = await assessOrganization(organizationId);
  let stored = 0;
  let notified = 0;

  for (const risk of risks) {
    const last = await prisma.deliveryRiskAssessment.findFirst({
      where: { organizationId, orderId: risk.orderId }, orderBy: { assessedAt: 'desc' },
    });
    if (!last || last.level !== risk.level || Math.abs(last.score - risk.score) >= HISTORY_SCORE_STEP) {
      await prisma.deliveryRiskAssessment.create({
        data: {
          organizationId, orderId: risk.orderId, score: risk.score, level: risk.level,
          breakdown: risk.breakdown as object[], reasons: risk.reasons, actions: risk.actions,
          projectedArrivalAt: risk.projectedArrivalAt, deadlineAt: risk.deadline,
        },
      });
      stored++;
    }

    if (atLeast(risk.level, settings.notifyLevel) && risk.level !== 'LOW') {
      const relatedEntity = `risk:${risk.orderId}:${risk.level}`;
      if (!(await prisma.notification.findFirst({ where: { organizationId, relatedEntity } }))) {
        await notify(organizationId, {
          category: 'RISK', type: risk.level === 'CRITICAL' ? 'ALERT' : 'WARNING', relatedEntity,
          title: `${risk.orderNumber} has ${risk.level.toLowerCase()} delivery risk`,
          message: `${risk.customerName}: score ${risk.score}/100. ${risk.reasons[0]}. ${risk.actions[0]}.`,
        });
        notified++;
      }
    }
  }
  await prisma.organization.update({ where: { id: organizationId }, data: { riskLastRunAt: new Date() } });
  return { assessed: risks.length, stored, notified };
}

/** Organizations whose own interval has passed since their last check */
export const isDue = (lastRunAt: Date | null, intervalMin: number, now = Date.now()) =>
  !lastRunAt || now - lastRunAt.getTime() >= intervalMin * 60_000;

export function startRiskMonitor() {
  let busy = false;
  return setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      for (const org of await prisma.organization.findMany({ where: { isActive: true }, select: { id: true, riskIntervalMin: true, riskLastRunAt: true } })) {
        if (isDue(org.riskLastRunAt, org.riskIntervalMin)) await runRiskCheck(org.id);
      }
    } catch (err) {
      logger.error('Risk monitor failed', { message: (err as Error).message });
    } finally {
      busy = false;
    }
  }, 30_000);
}

export { LEVELS };
