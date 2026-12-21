import { DriverStatus, OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { Point } from '../utils/geo.js';
import { emitToOrg } from '../sockets/index.js';
import { recordStatus } from './orderHistory.js';
import { findLegs, planRoute } from './routing.js';
import { rankCandidates } from './matching.js';
import { getWeights } from './dispatchWeights.js';

// Drivers in any other state cannot take new orders
export const ASSIGNABLE: DriverStatus[] = ['AVAILABLE', 'ON_DUTY'];
/** Window for the fairness factor and report */
export const FAIRNESS_DAYS = 7;
const taken = () => new AppError('The order or driver is no longer available', 409, 'NOT_AVAILABLE');

/** Pending orders can be dispatched; assigned ones can be moved until pickup. */
export async function findDispatchable(organizationId: string, id: string) {
  const order = await prisma.order.findFirst({ where: { id, organizationId }, include: { dispatch: true } });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  const current = order.dispatch?.status === 'ACTIVE' ? order.dispatch : null;
  const movable = !!current && !order.pickedUpAt && (order.status === 'ASSIGNED' || order.status === 'DELAYED');
  if (order.status !== 'PENDING' && !movable) {
    throw new AppError('This order can no longer be dispatched', 409, 'NOT_DISPATCHABLE');
  }
  return { order, current: movable ? current : null };
}

export type DispatchOrder = Awaited<ReturnType<typeof findDispatchable>>['order'];

export const positionOf = (v: { currentLongitude: number | null; currentLatitude: number | null }): Point | null =>
  v.currentLongitude != null && v.currentLatitude != null ? [v.currentLongitude, v.currentLatitude] : null;

/** Drivers who may take work, and vehicles that are free and in service. */
export async function eligible(organizationId: string) {
  const [drivers, vehicles, weights, recentRows] = await Promise.all([
    prisma.driver.findMany({
      where: { organizationId, isActive: true, status: { in: ASSIGNABLE } },
      include: { vehicle: true },
    }),
    prisma.vehicle.findMany({
      where: {
        organizationId, isActive: true, status: { not: 'IN_MAINTENANCE' },
        dispatches: { none: { status: 'ACTIVE' } },
      },
    }),
    getWeights(organizationId),
    prisma.dispatch.groupBy({
      by: ['driverId'],
      where: { organizationId, status: { not: 'CANCELLED' }, assignedAt: { gte: new Date(Date.now() - FAIRNESS_DAYS * 86_400_000) } },
      _count: { _all: true },
    }),
  ]);
  const recent = new Map(recentRows.map((r) => [r.driverId, r._count._all]));
  return { drivers, vehicles, weights, recent };
}

type Pool = Awaited<ReturnType<typeof eligible>>;

/** Driver and vehicle pairs who could take a load: a driver without a vehicle is offered the smallest spare one that fits. */
export function buildPairs(weightKg: number | null, { drivers, vehicles, recent }: Pool) {
  const spare = vehicles
    .filter((v) => !v.driverId && (!weightKg || v.capacityKg >= weightKg))
    .sort((a, b) => a.capacityKg - b.capacityKg)[0];

  return drivers.flatMap((d) => {
    const vehicle = d.vehicle ? vehicles.find((v) => v.id === d.vehicle!.id) : spare;
    if (!vehicle) return [];
    return [{
      driverId: d.id,
      name: `${d.firstName} ${d.lastName}`,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      capacityKg: vehicle.capacityKg,
      position: positionOf(vehicle),
      totalDeliveries: d.totalDeliveries,
      onTimeDeliveries: d.onTimeDeliveries,
      recentAssignments: recent.get(d.id) ?? 0,
    }];
  });
}

export function rank(order: DispatchOrder, pool: Pool) {
  const { weights } = pool;
  const pairs = buildPairs(order.weightKg, pool);

  return rankCandidates(pairs, {
    pickup: [order.pickupLongitude, order.pickupLatitude],
    dropoff: [order.deliveryLongitude, order.deliveryLatitude],
    weightKg: order.weightKg,
    priority: order.priority,
    deadline: order.scheduledAt,
  }, Date.now(), weights);
}

/** Drivers whose recommendation was rejected for this order. */
export async function rejectedDrivers(organizationId: string, orderId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { organizationId, entityType: 'Recommendation', entityId: orderId },
    select: { newData: true },
  });
  return new Set(logs.map((l) => (l.newData as { driverId?: string } | null)?.driverId));
}

export async function findCandidates(organizationId: string, orderId: string) {
  const { order } = await findDispatchable(organizationId, orderId);
  const [pool, rejected] = await Promise.all([eligible(organizationId), rejectedDrivers(organizationId, orderId)]);
  return rank(order, pool).filter((c) => !rejected.has(c.driverId));
}

/** Recommendations plus everything that may be picked by hand. */
export async function getOptions(organizationId: string, orderId: string) {
  const { order, current } = await findDispatchable(organizationId, orderId);
  const [pool, rejected] = await Promise.all([eligible(organizationId), rejectedDrivers(organizationId, orderId)]);
  return {
    candidates: rank(order, pool).filter((c) => !rejected.has(c.driverId)),
    rejectedCount: rejected.size,
    reassigning: !!current,
    drivers: pool.drivers.map((d) => ({ id: d.id, name: `${d.firstName} ${d.lastName}`, vehicleId: d.vehicle?.id ?? null })),
    vehicles: pool.vehicles
      .filter((v) => !order.weightKg || v.capacityKg >= order.weightKg)
      .map((v) => ({ id: v.id, plateNumber: v.plateNumber, capacityKg: v.capacityKg })),
  };
}

export async function rejectRecommendation(organizationId: string, userId: string, orderId: string, driverId: string) {
  await findDispatchable(organizationId, orderId);
  await prisma.auditLog.create({
    data: {
      organizationId, userId, action: 'UPDATE', entityType: 'Recommendation', entityId: orderId,
      newData: { driverId },
    },
  });
}

export async function routeOptions(organizationId: string, orderId: string) {
  const { order } = await findDispatchable(organizationId, orderId);
  return findLegs([order.pickupLongitude, order.pickupLatitude], [order.deliveryLongitude, order.deliveryLatitude], true);
}

export async function assignmentHistory(organizationId: string, orderId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { organizationId, entityId: orderId, action: { in: ['DISPATCH_ASSIGN', 'DISPATCH_CANCEL'] } },
    orderBy: { createdAt: 'desc' },
    include: { user: { select: { firstName: true, lastName: true } } },
  });
  return logs.map((l) => ({
    id: l.id,
    action: l.action === 'DISPATCH_ASSIGN' ? 'Assigned' : 'Removed',
    ...(l.newData as { driver: string; plate: string }),
    by: l.user ? `${l.user.firstName} ${l.user.lastName}` : 'System',
    createdAt: l.createdAt,
  }));
}

export interface AssignOptions {
  /** Manual vehicle choice; defaults to the driver's own or the best spare */
  vehicleId?: string;
  routeOption?: number;
  /** Set when the manager approved a what-if simulation; the order must be unchanged since */
  via?: 'simulation';
  /** Why the manager did not follow the top recommendation (kept in the audit log) */
  overrideReason?: string;
}

export async function assignOrder(
  organizationId: string, userId: string, orderId: string, driverId: string,
  aiAssisted = false, options: AssignOptions = {}
) {
  const { order, current } = await findDispatchable(organizationId, orderId);
  if (options.via === 'simulation' && order.status !== 'PENDING') {
    throw new AppError('The order changed after the simulation. Run it again.', 409, 'STALE_SIMULATION');
  }
  const pool = await eligible(organizationId);
  const driver = pool.drivers.find((d) => d.id === driverId);
  if (!driver) throw taken();

  // Every choice, manual or recommended, is validated again here
  const ranking = rank(order, pool);
  const vehicleId = options.vehicleId ?? ranking.find((c) => c.driverId === driverId)?.vehicleId;
  const vehicle = pool.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) throw new AppError('No free vehicle is available for this driver and load', 409, 'NO_VEHICLE');
  if (order.weightKg && vehicle.capacityKg < order.weightKg) {
    throw new AppError(`${vehicle.plateNumber} cannot carry ${order.weightKg} kg`, 409, 'OVER_CAPACITY');
  }

  const pickup: Point = [order.pickupLongitude, order.pickupLatitude];
  const dropoff: Point = [order.deliveryLongitude, order.deliveryLatitude];
  const from = positionOf(vehicle) ?? pickup;
  const plan = await planRoute(from, pickup, dropoff, options.routeOption);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    // Conditional updates so two dispatchers cannot claim the same order or driver
    if (current) {
      const previous = await tx.driver.findUniqueOrThrow({ where: { id: current.driverId } });
      const oldVehicle = await tx.vehicle.findUniqueOrThrow({ where: { id: current.vehicleId } });
      await tx.driver.updateMany({ where: { id: previous.id, status: 'ON_DELIVERY' }, data: { status: 'AVAILABLE' } });
      await tx.auditLog.create({
        data: {
          organizationId, userId, action: 'DISPATCH_CANCEL', entityType: 'Order', entityId: orderId,
          newData: { driver: `${previous.firstName} ${previous.lastName}`, plate: oldVehicle.plateNumber },
        },
      });
    }
    // A manually chosen vehicle moves to this driver
    if (vehicle.driverId !== driverId) {
      await tx.vehicle.updateMany({ where: { driverId }, data: { driverId: null, status: 'ACTIVE' } });
      await tx.vehicle.update({ where: { id: vehicle.id }, data: { driverId, status: 'ASSIGNED' } });
    }
    const claimedOrder = await tx.order.updateMany({
      where: { id: orderId, status: order.status, pickedUpAt: null },
      data: { status: 'ASSIGNED', estimatedDuration: plan.durationMin, estimatedDistance: plan.distanceKm },
    });
    const claimedDriver = await tx.driver.updateMany({
      where: { id: driverId, status: { in: ASSIGNABLE } },
      data: { status: 'ON_DELIVERY' },
    });
    if (!claimedOrder.count || !claimedDriver.count) throw taken();

    const data = {
      driverId, vehicleId: vehicle.id, createdById: userId, status: 'ACTIVE' as const,
      assignedAt: now, startedAt: now, aiAssisted, completedAt: null, cancelledAt: null,
    };
    // An order has one dispatch record; a retried order reuses it
    const dispatch = await tx.dispatch.upsert({
      where: { orderId },
      create: { organizationId, orderId, ...data },
      update: data,
    });
    const route = {
      status: 'ACTIVE' as const,
      geometryJson: {
        coordinates: plan.coordinates, pickupFraction: plan.pickupFraction, straight: plan.straight,
      } as unknown as Prisma.InputJsonValue,
      distanceKm: plan.distanceKm, durationMin: plan.durationMin,
      startLatitude: from[1], startLongitude: from[0], endLatitude: dropoff[1], endLongitude: dropoff[0],
      startedAt: now, completedAt: null,
    };
    await tx.route.upsert({
      where: { dispatchId: dispatch.id },
      create: { organizationId, dispatchId: dispatch.id, ...route },
      update: route,
    });
    await tx.auditLog.create({
      data: {
        organizationId, userId, action: 'DISPATCH_ASSIGN', entityType: 'Order', entityId: orderId,
        newData: {
          driverId, vehicleId: vehicle.id, driver: `${driver.firstName} ${driver.lastName}`, plate: vehicle.plateNumber,
          ...(options.via && { via: options.via }),
          // What the system recommended at this moment, and whether the manager followed it
          decision: {
            recommendedDriverId: ranking[0]?.driverId ?? null, recommendedScore: ranking[0]?.score ?? null,
            chosenRank: ranking.findIndex((c) => c.driverId === driverId) + 1 || null,
            chosenScore: ranking.find((c) => c.driverId === driverId)?.score ?? null,
            followedTop: ranking[0]?.driverId === driverId, weights: { ...pool.weights },
            overrideReason: ranking[0]?.driverId === driverId ? null : options.overrideReason ?? null,
          },
        },
      },
    });
  });

  await recordStatus(orderId, 'ASSIGNED', null, current ? 'Reassigned' : aiAssisted ? 'Assigned from an AI suggestion' : options.via ? 'Assigned after a what-if simulation' : null);
  emitToOrg(organizationId, 'dispatch:changed');
  return { orderId, driverId };
}

/** Ends an order's active dispatch and frees the driver when the order stops being in progress. */
export async function syncDispatch(organizationId: string, orderId: string, status: OrderStatus) {
  if (status === 'ASSIGNED' || status === 'PICKED_UP' || status === 'IN_TRANSIT' || status === 'DELAYED') return;
  const dispatch = await prisma.dispatch.findFirst({ where: { organizationId, orderId, status: 'ACTIVE' } });
  if (!dispatch) return;

  const now = new Date();
  const done = status === 'DELIVERED';
  const ended = done ? 'COMPLETED' : status === 'FAILED' ? 'FAILED' : 'CANCELLED';
  // A driver carrying a batch stays on delivery until the last order is finished
  const stillBusy = (await prisma.dispatch.count({ where: { driverId: dispatch.driverId, status: 'ACTIVE', id: { not: dispatch.id } } })) > 0;
  await prisma.$transaction([
    prisma.dispatch.update({
      where: { id: dispatch.id },
      data: { status: ended, ...(done ? { completedAt: now } : { cancelledAt: now }) },
    }),
    prisma.route.updateMany({
      where: { dispatchId: dispatch.id },
      data: { status: done ? 'COMPLETED' : 'CANCELLED', completedAt: now },
    }),
    prisma.driver.updateMany({
      where: { id: dispatch.driverId, status: 'ON_DELIVERY' },
      data: { ...(!stillBusy && { status: 'AVAILABLE' as const }), ...(done && { totalDeliveries: { increment: 1 } }) },
    }),
  ]);
  if (done) {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (order && (!order.scheduledAt || (order.deliveredAt ?? now) <= order.scheduledAt)) {
      await prisma.driver.update({ where: { id: dispatch.driverId }, data: { onTimeDeliveries: { increment: 1 } } });
    }
  }
  emitToOrg(organizationId, 'dispatch:changed');
}
