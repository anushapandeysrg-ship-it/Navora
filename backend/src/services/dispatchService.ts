import { OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { Point } from '../utils/geo.js';
import { emitToOrg } from '../sockets/index.js';
import { planRoute } from './routing.js';
import { rankCandidates } from './matching.js';

const taken = () => new AppError('The order or driver is no longer available', 409, 'NOT_AVAILABLE');

async function findPendingOrder(organizationId: string, id: string) {
  const order = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== 'PENDING') throw new AppError('Only pending orders can be dispatched', 409, 'NOT_PENDING');
  return order;
}

export async function findCandidates(organizationId: string, orderId: string) {
  const order = await findPendingOrder(organizationId, orderId);
  const drivers = await prisma.driver.findMany({
    where: { organizationId, isActive: true, status: 'AVAILABLE', vehicle: { isActive: true, status: { not: 'IN_MAINTENANCE' } } },
    include: { vehicle: true },
  });
  return rankCandidates(
    drivers.map((d) => ({
      driverId: d.id,
      name: `${d.firstName} ${d.lastName}`,
      vehicleId: d.vehicle!.id,
      plateNumber: d.vehicle!.plateNumber,
      capacityKg: d.vehicle!.capacityKg,
      position:
        d.vehicle!.currentLongitude != null && d.vehicle!.currentLatitude != null
          ? [d.vehicle!.currentLongitude, d.vehicle!.currentLatitude]
          : null,
      totalDeliveries: d.totalDeliveries,
      onTimeDeliveries: d.onTimeDeliveries,
    })),
    [order.pickupLongitude, order.pickupLatitude],
    order.weightKg
  );
}

export async function assignOrder(organizationId: string, userId: string, orderId: string, driverId: string, aiAssisted = false) {
  const order = await findPendingOrder(organizationId, orderId);
  const candidate = (await findCandidates(organizationId, orderId)).find((c) => c.driverId === driverId);
  if (!candidate) throw taken();

  const vehicle = await prisma.vehicle.findUniqueOrThrow({ where: { id: candidate.vehicleId } });
  const pickup: Point = [order.pickupLongitude, order.pickupLatitude];
  const from: Point =
    vehicle.currentLongitude != null && vehicle.currentLatitude != null
      ? [vehicle.currentLongitude, vehicle.currentLatitude]
      : pickup;
  const dropoff: Point = [order.deliveryLongitude, order.deliveryLatitude];
  const plan = await planRoute(from, pickup, dropoff);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    // Conditional updates so two dispatchers cannot claim the same order or driver
    const claimedOrder = await tx.order.updateMany({
      where: { id: orderId, status: 'PENDING' },
      data: { status: 'ASSIGNED', estimatedDuration: plan.durationMin, estimatedDistance: plan.distanceKm },
    });
    const claimedDriver = await tx.driver.updateMany({
      where: { id: driverId, status: 'AVAILABLE' },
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
        newData: { driverId, vehicleId: vehicle.id },
      },
    });
  });

  emitToOrg(organizationId, 'dispatch:changed');
  return { orderId, driverId };
}

/** Ends an order's active dispatch and frees the driver when the order stops being in progress. */
export async function syncDispatch(organizationId: string, orderId: string, status: OrderStatus) {
  if (status === 'ASSIGNED' || status === 'PICKED_UP' || status === 'IN_TRANSIT') return;
  const dispatch = await prisma.dispatch.findFirst({ where: { organizationId, orderId, status: 'ACTIVE' } });
  if (!dispatch) return;

  const now = new Date();
  const done = status === 'DELIVERED';
  const ended = done ? 'COMPLETED' : status === 'FAILED' ? 'FAILED' : 'CANCELLED';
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
      data: { status: 'AVAILABLE', ...(done && { totalDeliveries: { increment: 1 } }) },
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
