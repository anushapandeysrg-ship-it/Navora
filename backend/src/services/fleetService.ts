// Fleet view and the GPS simulator. Positions are SIMULATED from each route and
// its start time. No location history is stored, to keep the database small.
import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Point, pointAlong } from '../utils/geo.js';
import { emitToOrg } from '../sockets/index.js';
import { syncDispatch } from './dispatchService.js';

interface Geometry {
  coordinates: Point[];
  pickupFraction: number;
  straight: boolean;
}

/** Progress is 0 to 1. Simulated time runs SIM_SPEEDUP times faster than real time. */
export function progressOf(startedAt: Date, durationMin: number, now = Date.now()) {
  return Math.min(1, ((now - startedAt.getTime()) * env.SIM_SPEEDUP) / (durationMin * 60_000));
}

function activeDispatches(organizationId?: string) {
  return prisma.dispatch.findMany({
    where: { organizationId, status: 'ACTIVE' },
    include: { order: true, route: true, driver: true },
  });
}

export async function getFleet(organizationId: string) {
  const [vehicles, dispatches] = await Promise.all([
    prisma.vehicle.findMany({
      where: { organizationId, isActive: true },
      orderBy: { plateNumber: 'asc' },
      include: { driver: { select: { firstName: true, lastName: true } } },
    }),
    activeDispatches(organizationId),
  ]);
  return vehicles.map((v) => {
    const d = dispatches.find((x) => x.vehicleId === v.id && x.route?.startedAt);
    let trip = null;
    if (d) {
      const geometry = d.route!.geometryJson as unknown as Geometry;
      const progress = progressOf(d.route!.startedAt!, d.route!.durationMin ?? 1);
      const etaMin = Math.ceil((1 - progress) * (d.route!.durationMin ?? 1));
      trip = {
        orderNumber: d.order.orderNumber,
        customerName: d.order.customerName,
        status: d.order.status,
        path: geometry.coordinates,
        straight: geometry.straight,
        distanceKm: d.route!.distanceKm,
        durationMin: d.route!.durationMin,
        etaMin,
        late: !!d.order.scheduledAt && Date.now() + etaMin * 60_000 > d.order.scheduledAt.getTime(),
        pickup: [d.order.pickupLongitude, d.order.pickupLatitude] as Point,
        dropoff: [d.order.deliveryLongitude, d.order.deliveryLatitude] as Point,
      };
    }
    return {
      id: v.id,
      plateNumber: v.plateNumber,
      status: v.status,
      driver: v.driver ? `${v.driver.firstName} ${v.driver.lastName}` : null,
      position:
        v.currentLongitude != null && v.currentLatitude != null
          ? ([v.currentLongitude, v.currentLatitude] as Point)
          : null,
      trip,
    };
  });
}

/** Moves every active vehicle and advances its order at pickup and drop-off. */
export async function simulateTick() {
  for (const d of await activeDispatches()) {
    if (!d.route?.startedAt) continue;
    const geometry = d.route.geometryJson as unknown as Geometry;
    const progress = progressOf(d.route.startedAt, d.route.durationMin ?? 1);
    const [lng, lat] = pointAlong(geometry.coordinates, progress);
    await prisma.vehicle.update({
      where: { id: d.vehicleId },
      data: { currentLongitude: lng, currentLatitude: lat, lastLocationAt: new Date() },
    });
    emitToOrg(d.organizationId, 'vehicle:location', { vehicleId: d.vehicleId, position: [lng, lat] });

    if (progress >= 1) {
      await prisma.order.update({ where: { id: d.orderId }, data: { status: 'DELIVERED', deliveredAt: new Date() } });
      await syncDispatch(d.organizationId, d.orderId, 'DELIVERED');
      await prisma.notification.create({
        data: {
          organizationId: d.organizationId, type: 'SUCCESS', relatedEntity: `order:${d.orderId}`,
          title: `${d.order.orderNumber} delivered`,
          message: `${d.driver.firstName} delivered the order to ${d.order.customerName}.`,
        },
      });
    } else if (progress >= geometry.pickupFraction && d.order.status !== 'IN_TRANSIT') {
      await prisma.order.update({
        where: { id: d.orderId },
        data: { status: 'IN_TRANSIT', pickedUpAt: d.order.pickedUpAt ?? new Date() },
      });
      emitToOrg(d.organizationId, 'dispatch:changed');
    }
  }
}

/** One notification per order that is overdue, or whose ETA is past its deadline. */
export async function detectDelays() {
  const orders = await prisma.order.findMany({
    where: { status: { in: ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] }, scheduledAt: { not: null } },
    include: { dispatch: { include: { route: true } } },
  });
  for (const order of orders) {
    const route = order.dispatch?.status === 'ACTIVE' ? order.dispatch.route : null;
    const remaining = route?.startedAt
      ? (1 - progressOf(route.startedAt, route.durationMin ?? 1)) * (route.durationMin ?? 1) * 60_000
      : 0;
    const overdue = Date.now() > order.scheduledAt!.getTime();
    if (!overdue && Date.now() + remaining <= order.scheduledAt!.getTime()) continue;

    const relatedEntity = `delay:${order.id}`;
    if (await prisma.notification.findFirst({ where: { relatedEntity } })) continue;
    await prisma.notification.create({
      data: {
        organizationId: order.organizationId, relatedEntity,
        type: overdue ? 'ALERT' : 'WARNING',
        title: `${order.orderNumber} ${overdue ? 'is overdue' : 'is at risk'}`,
        message: `${order.customerName}: ${overdue ? 'the delivery time has passed.' : 'the estimated arrival is after the delivery time.'}`,
      },
    });
    emitToOrg(order.organizationId, 'dispatch:changed');
  }
}

export function startSimulator() {
  let ticks = 0;
  let busy = false;
  return setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await simulateTick();
      if (ticks++ % 20 === 0) await detectDelays();
    } catch (err) {
      logger.error('Simulator tick failed', { message: (err as Error).message });
    } finally {
      busy = false;
    }
  }, 3000);
}
