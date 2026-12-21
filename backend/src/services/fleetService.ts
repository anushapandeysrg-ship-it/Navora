// Fleet view and the GPS simulator. Positions are SIMULATED from each route and
// its start time. No location history is stored, to keep the database small.
import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Point, pointAlong, travelledPath } from '../utils/geo.js';
import { emitToOrg } from '../sockets/index.js';
import { recordStatus } from './orderHistory.js';
import { notify } from './notify.js';
import { syncDispatch } from './dispatchService.js';

interface Geometry {
  coordinates: Point[];
  pickupFraction: number;
  straight: boolean;
  /** Present on the route of an approved delivery batch: where each pickup and delivery happens along the path */
  stops?: { orderId: string; type: 'PICKUP' | 'DELIVERY'; fraction: number }[];
}

/** Progress is 0 to 1. Simulated time runs SIM_SPEEDUP times faster than real time. */
export function progressOf(startedAt: Date, durationMin: number, now = Date.now()) {
  return Math.min(1, Math.max(0, (now - startedAt.getTime()) * env.SIM_SPEEDUP) / (durationMin * 60_000));
}

function activeDispatches(organizationId?: string) {
  return prisma.dispatch.findMany({
    where: { organizationId, status: 'ACTIVE' },
    include: { order: true, route: true, driver: true, organization: { select: { simulationPausedAt: true } } },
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
      const progress = progressOf(d.route!.startedAt!, d.route!.durationMin ?? 1, d.organization.simulationPausedAt?.getTime());
      const etaMin = Math.ceil((1 - progress) * (d.route!.durationMin ?? 1));
      trip = {
        orderNumber: d.order.orderNumber,
        customerName: d.order.customerName,
        status: d.order.status,
        path: geometry.coordinates,
        travelled: travelledPath(geometry.coordinates, progress),
        straight: geometry.straight,
        distanceKm: d.route!.distanceKm,
        durationMin: d.route!.durationMin,
        etaMin,
        batchOrders: d.batchId ? dispatches.filter((x) => x.batchId === d.batchId).length : null,
        progress: Math.round(progress * 100),
        late: !!d.order.scheduledAt && Date.now() + etaMin * 60_000 > d.order.scheduledAt.getTime(),
        pickup: [d.order.pickupLongitude, d.order.pickupLatitude] as Point,
        dropoff: [d.order.deliveryLongitude, d.order.deliveryLatitude] as Point,
      };
    }
    return {
      id: v.id,
      plateNumber: v.plateNumber,
      status: v.status,
      lastLocationAt: v.lastLocationAt,
      driver: v.driver ? `${v.driver.firstName} ${v.driver.lastName}` : null,
      position:
        v.currentLongitude != null && v.currentLatitude != null
          ? ([v.currentLongitude, v.currentLatitude] as Point)
          : null,
      trip,
    };
  });
}

/** A batch route carries several orders: each is picked up and delivered as the vehicle passes its stop. */
async function advanceBatch(organizationId: string, stops: NonNullable<Geometry['stops']>, progress: number) {
  const orders = await prisma.order.findMany({
    where: { organizationId, id: { in: [...new Set(stops.map((s) => s.orderId))] } },
    select: { id: true, status: true, pickedUpAt: true },
  });
  const pickedUp = async (id: string) => {
    await prisma.order.update({ where: { id }, data: { status: 'IN_TRANSIT', pickedUpAt: new Date() } });
    await recordStatus(id, 'IN_TRANSIT');
    emitToOrg(organizationId, 'dispatch:changed');
  };
  for (const stop of stops) {
    if (stop.fraction > progress) break;
    const order = orders.find((o) => o.id === stop.orderId);
    if (!order) continue;
    if (stop.type === 'PICKUP' && order.status === 'ASSIGNED') {
      await pickedUp(order.id);
      order.status = 'IN_TRANSIT';
    } else if (stop.type === 'DELIVERY' && (order.status === 'ASSIGNED' || order.status === 'IN_TRANSIT' || order.status === 'PICKED_UP')) {
      if (order.status === 'ASSIGNED') await pickedUp(order.id);
      await prisma.order.update({ where: { id: order.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } });
      await recordStatus(order.id, 'DELIVERED');
      await syncDispatch(organizationId, order.id, 'DELIVERED');
      order.status = 'DELIVERED';
    }
  }
}

/** Moves every active vehicle and advances its order at pickup and drop-off. */
export async function simulateTick() {
  for (const d of await activeDispatches()) {
    if (!d.route?.startedAt || d.organization.simulationPausedAt) continue;
    const geometry = d.route.geometryJson as unknown as Geometry;
    const progress = progressOf(d.route.startedAt, d.route.durationMin ?? 1);
    const [lng, lat] = pointAlong(geometry.coordinates, progress);
    await prisma.vehicle.update({
      where: { id: d.vehicleId },
      data: { currentLongitude: lng, currentLatitude: lat, lastLocationAt: new Date() },
    });
    emitToOrg(d.organizationId, 'vehicle:location', {
      vehicleId: d.vehicleId, position: [lng, lat], at: new Date().toISOString(),
    });

    if (geometry.stops) {
      await advanceBatch(d.organizationId, geometry.stops, progress);
      continue;
    }
    if (progress >= 1) {
      await prisma.order.update({ where: { id: d.orderId }, data: { status: 'DELIVERED', deliveredAt: new Date() } });
      await recordStatus(d.orderId, 'DELIVERED');
      await syncDispatch(d.organizationId, d.orderId, 'DELIVERED');
    } else if (progress >= geometry.pickupFraction && (d.order.status === 'ASSIGNED' || d.order.status === 'PICKED_UP')) {
      await prisma.order.update({
        where: { id: d.orderId },
        data: { status: 'IN_TRANSIT', pickedUpAt: d.order.pickedUpAt ?? new Date() },
      });
      await recordStatus(d.orderId, 'IN_TRANSIT');
      emitToOrg(d.organizationId, 'dispatch:changed');
    }
  }
}

/** One notification per order that is overdue, or whose ETA is past its deadline. */
export async function detectDelays() {
  const orders = await prisma.order.findMany({
    where: { status: { in: ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELAYED'] }, scheduledAt: { not: null } },
    include: { dispatch: { include: { route: true } }, organization: { select: { simulationPausedAt: true } } },
  });
  for (const order of orders) {
    const route = order.dispatch?.status === 'ACTIVE' ? order.dispatch.route : null;
    const remaining = route?.startedAt
      ? (1 - progressOf(route.startedAt, route.durationMin ?? 1, order.organization.simulationPausedAt?.getTime())) *
        (route.durationMin ?? 1) * 60_000
      : 0;
    const overdue = Date.now() > order.scheduledAt!.getTime();
    if (!overdue && Date.now() + remaining <= order.scheduledAt!.getTime()) continue;

    const relatedEntity = `delay:${order.id}`;
    if (await prisma.notification.findFirst({ where: { relatedEntity } })) continue;
    await prisma.notification.create({
      data: {
        organizationId: order.organizationId, relatedEntity, category: 'DELAYED',
        type: overdue ? 'ALERT' : 'WARNING',
        title: `${order.orderNumber} ${overdue ? 'is overdue' : 'is at risk'}`,
        message: `${order.customerName}: ${overdue ? 'the delivery time has passed.' : 'the estimated arrival is after the delivery time.'}`,
      },
    });
    emitToOrg(order.organizationId, 'dispatch:changed');
  }
}

export async function isSimulationRunning(organizationId: string) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  return !org.simulationPausedAt;
}

/** Stopping freezes vehicles; resuming shifts start times so they continue from the same spot. */
export async function setSimulationRunning(organizationId: string, running: boolean) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const pausedAt = org.simulationPausedAt;
  if (running === !pausedAt) return { running };

  const now = Date.now();
  if (running) {
    const routes = await prisma.route.findMany({ where: { organizationId, status: 'ACTIVE', startedAt: { not: null } } });
    await prisma.$transaction([
      ...routes.map((r) =>
        prisma.route.update({
          where: { id: r.id },
          // A trip dispatched during the stop simply starts now
          data: { startedAt: new Date(Math.min(now, r.startedAt!.getTime() + (now - pausedAt!.getTime()))) },
        })
      ),
      prisma.organization.update({ where: { id: organizationId }, data: { simulationPausedAt: null } }),
    ]);
  } else {
    await prisma.organization.update({ where: { id: organizationId }, data: { simulationPausedAt: new Date(now) } });
  }
  emitToOrg(organizationId, 'dispatch:changed');
  return { running };
}

/** One notification per vehicle and due date, a week ahead. */
export async function detectMaintenanceDue() {
  const vehicles = await prisma.vehicle.findMany({
    where: { isActive: true, maintenanceDueAt: { lte: new Date(Date.now() + 7 * 86_400_000) } },
  });
  for (const v of vehicles) {
    const due = v.maintenanceDueAt!.toISOString().slice(0, 10);
    const relatedEntity = `vehicle:${v.id}`;
    const title = `${v.plateNumber} maintenance due ${due}`;
    if (await prisma.notification.findFirst({ where: { relatedEntity, title } })) continue;
    await notify(v.organizationId, {
      category: 'MAINTENANCE', type: 'WARNING', relatedEntity, title,
      message: `${v.make} ${v.model} needs service.`,
    });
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
      if (ticks++ % 20 === 0) {
        await detectDelays();
        await detectMaintenanceDue();
      }
    } catch (err) {
      logger.error('Simulator tick failed', { message: (err as Error).message });
    } finally {
      busy = false;
    }
  }, 3000);
}
