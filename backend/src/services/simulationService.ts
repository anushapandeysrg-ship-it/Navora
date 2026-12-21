// What-if dispatch simulator. Strictly read-only: it writes nothing, sends no
// notifications and reserves nothing. It reuses the dispatch eligibility pool and
// scoring, so a simulated score matches what the Dispatch page would show.
// Approval goes through assignOrder, which validates everything again.
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { distanceKm, Point } from '../utils/geo.js';
import { ASSIGNABLE, DispatchOrder, eligible, rank } from './dispatchService.js';
import { rankCandidates, estimateMinutes } from './matching.js';
import { findLegs } from './routing.js';

export interface CandidateInput {
  driverId: string;
  vehicleId?: string;
}

type Pool = Awaited<ReturnType<typeof eligible>>;

const round1 = (n: number) => Math.round(n * 10) / 10;
const minutes = (ms: number) => Math.round(ms / 60_000);
const humanize = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Reasons a driver and vehicle cannot be assigned. Empty means eligible. */
export function findBlockers(
  driver: { status: string },
  vehicle: { status: string; capacityKg: number; plateNumber: string; onDelivery: boolean } | null,
  loadKg: number | null
) {
  const blockers: string[] = [];
  if (!(ASSIGNABLE as string[]).includes(driver.status)) blockers.push(`Driver is ${humanize(driver.status).toLowerCase()}`);
  if (!vehicle) {
    blockers.push('No free vehicle is available for this driver');
  } else {
    if (vehicle.status === 'IN_MAINTENANCE') blockers.push(`${vehicle.plateNumber} is under maintenance`);
    if (vehicle.onDelivery) blockers.push(`${vehicle.plateNumber} is on another delivery`);
    if (loadKg && vehicle.capacityKg < loadKg) {
      blockers.push(`${vehicle.plateNumber} carries ${vehicle.capacityKg} kg, the load is ${loadKg} kg`);
    }
  }
  return blockers;
}

/** The pool left after a driver and vehicle are taken, as assignOrder would leave it. */
export function poolAfter(pool: Pool, driverId: string, vehicleId: string): Pool {
  const chosen = pool.drivers.find((d) => d.id === driverId);
  return {
    ...pool,
    drivers: pool.drivers
      .filter((d) => d.id !== driverId)
      // A driver whose vehicle is taken has none until a spare is found
      .map((d) => (d.vehicle?.id === vehicleId ? { ...d, vehicle: null } : d)),
    vehicles: pool.vehicles
      .filter((v) => v.id !== vehicleId)
      // The chosen driver's own vehicle, if different, is released
      .map((v) => (chosen?.vehicle?.id === v.id ? { ...v, driverId: null } : v)),
  };
}

function best(order: DispatchOrder, pool: Pool) {
  return rank(order, pool)[0] ?? null;
}

export async function simulate(organizationId: string, orderId: string, inputs?: CandidateInput[]) {
  const order = await prisma.order.findFirst({ where: { id: orderId, organizationId }, include: { dispatch: true } });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== 'PENDING') {
    throw new AppError('Only pending orders can be simulated', 409, 'NOT_PENDING');
  }

  const now = Date.now();
  const pool = await eligible(organizationId);
  const requested = inputs ?? rank(order, pool).slice(0, 3).map((c) => ({ driverId: c.driverId, vehicleId: c.vehicleId }));
  const seen = new Set<string>();
  const unique = requested.filter((c) => {
    const key = `${c.driverId}:${c.vehicleId ?? ''}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
  if (unique.length === 0) throw new AppError('No eligible candidates to simulate', 409, 'NO_CANDIDATES');

  // Candidates may be ineligible: the point is to show why
  const [drivers, vehicles, activeDispatches, recent, pending, totalVehicles] = await Promise.all([
    prisma.driver.findMany({
      where: { organizationId, isActive: true, id: { in: unique.map((c) => c.driverId) } },
      include: { vehicle: true },
    }),
    prisma.vehicle.findMany({
      where: { organizationId, isActive: true, id: { in: unique.flatMap((c) => (c.vehicleId ? [c.vehicleId] : [])) } },
    }),
    prisma.dispatch.findMany({ where: { organizationId, status: 'ACTIVE' }, select: { driverId: true, vehicleId: true } }),
    prisma.dispatch.groupBy({
      by: ['driverId'],
      where: { organizationId, status: 'COMPLETED', completedAt: { gte: new Date(now - 86_400_000) } },
      _count: { _all: true },
    }),
    prisma.order.findMany({
      where: { organizationId, status: 'PENDING', id: { not: order.id } },
      orderBy: [{ scheduledAt: { sort: 'asc', nulls: 'last' } }],
      take: 20,
      include: { dispatch: true },
    }),
    prisma.vehicle.count({ where: { organizationId, isActive: true } }),
  ]);

  const driverById = new Map(drivers.map((d) => [d.id, d]));
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  for (const c of unique) {
    if (!driverById.has(c.driverId)) throw new AppError('Driver not found', 404, 'NOT_FOUND');
    if (c.vehicleId && !vehicleById.has(c.vehicleId)) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
  }

  const pickup: Point = [order.pickupLongitude, order.pickupLatitude];
  const dropoff: Point = [order.deliveryLongitude, order.deliveryLatitude];
  const deadline = order.scheduledAt;
  const onDeliveryVehicles = new Set(activeDispatches.map((d) => d.vehicleId));
  const activeByDriver = new Map<string, number>();
  for (const d of activeDispatches) activeByDriver.set(d.driverId, (activeByDriver.get(d.driverId) ?? 0) + 1);
  const doneByDriver = new Map(recent.map((r) => [r.driverId, r._count._all]));
  // The delivery leg is the same for everyone
  const [deliveryLeg] = await findLegs(pickup, dropoff);

  const evaluated = await Promise.all(
    unique.map(async (input) => {
      const driver = driverById.get(input.driverId)!;
      // A free vehicle the driver would get: chosen, own, or the smallest spare that fits
      const spare = pool.vehicles
        .filter((v) => !v.driverId && (!order.weightKg || v.capacityKg >= order.weightKg))
        .sort((a, b) => a.capacityKg - b.capacityKg)[0];
      const vehicle = input.vehicleId ? vehicleById.get(input.vehicleId)! : (driver.vehicle ?? spare ?? null);
      const blockers = findBlockers(
        driver,
        vehicle && { ...vehicle, onDelivery: onDeliveryVehicles.has(vehicle.id) },
        order.weightKg
      );
      const position: Point | null =
        vehicle?.currentLongitude != null && vehicle.currentLatitude != null ? [vehicle.currentLongitude, vehicle.currentLatitude] : null;
      const [approach] = position ? await findLegs(position, pickup) : [null];

      const pickupKm = approach ? approach.distanceKm : null;
      const pickupMin = approach ? approach.durationMin : estimateMinutes(15);
      const deliveryMin = deliveryLeg!.durationMin;
      const arrivalAt = new Date(now + (pickupMin + deliveryMin) * 60_000);
      const slackMin = deadline ? minutes(deadline.getTime() - arrivalAt.getTime()) : null;

      return { input, driver, vehicle, blockers, position, pickupKm, pickupMin, deliveryMin, arrivalAt, slackMin, approach };
    })
  );

  const ranked = new Map(
    rankCandidates(
      evaluated.filter((e) => e.vehicle && e.blockers.length === 0).map((e) => ({
        driverId: e.driver.id,
        name: `${e.driver.firstName} ${e.driver.lastName}`,
        vehicleId: e.vehicle!.id,
        plateNumber: e.vehicle!.plateNumber,
        capacityKg: e.vehicle!.capacityKg,
        position: e.position,
        totalDeliveries: e.driver.totalDeliveries,
        onTimeDeliveries: e.driver.onTimeDeliveries,
        recentAssignments: pool.recent.get(e.driver.id) ?? 0,
      })),
      { pickup, dropoff, weightKg: order.weightKg, priority: order.priority, deadline },
      now,
      pool.weights
    ).map((r) => [r.driverId, r])
  );

  // Impact on the other waiting orders: do they still have a driver, and is the deadline still reachable?
  const feasibleNow = (o: DispatchOrder, p: Pool) => rank(o, p).some((c) => c.meetsDeadline !== false);
  const pendingBefore = pending.map((o) => ({ o, top: best(o, pool) }));
  const waitingWithOption = pendingBefore.filter((p) => p.top && feasibleNow(p.o, pool)).length;

  const candidates = evaluated.map((e) => {
    const eligibleNow = e.blockers.length === 0 && !!e.vehicle;
    const scored = ranked.get(e.driver.id);
    const driverName = `${e.driver.firstName} ${e.driver.lastName}`;

    let impact = null;
    if (eligibleNow) {
      const after = poolAfter(pool, e.driver.id, e.vehicle!.id);
      const affected = pendingBefore.flatMap(({ o, top }) => {
        const next = best(o, after);
        const lostFeasible = feasibleNow(o, pool) && !feasibleNow(o, after);
        const change = top && !next ? 'no_option' : lostFeasible ? 'deadline_at_risk' : top && next && next.score < top.score ? 'worse' : null;
        return change
          ? [{
              orderNumber: o.orderNumber, customerName: o.customerName, change,
              before: top && { driver: top.name, score: top.score },
              after: next && { driver: next.name, score: next.score },
            }]
          : [];
      });
      const takenFrom = pool.drivers.find((d) => d.id !== e.driver.id && d.vehicle?.id === e.vehicle!.id);
      impact = {
        otherPendingOrders: pending.length,
        affectedOrders: affected,
        vehicleTakenFrom: takenFrom ? `${takenFrom.firstName} ${takenFrom.lastName}` : null,
        // Only idle drivers and vehicles are assignable, so deliveries in progress are untouched
        activeDeliveriesAffected: 0,
        scenario: {
          before: {
            idleDrivers: pool.drivers.length, freeVehicles: pool.vehicles.length,
            vehiclesOnDelivery: onDeliveryVehicles.size, totalVehicles, waitingOrders: pending.length + 1,
            waitingWithFeasibleDriver: waitingWithOption,
            driverActiveDeliveries: activeByDriver.get(e.driver.id) ?? 0,
          },
          after: {
            idleDrivers: after.drivers.length, freeVehicles: after.vehicles.length,
            vehiclesOnDelivery: onDeliveryVehicles.size + 1, totalVehicles, waitingOrders: pending.length,
            waitingWithFeasibleDriver: pendingBefore.filter((p) => feasibleNow(p.o, after)).length,
            driverActiveDeliveries: (activeByDriver.get(e.driver.id) ?? 0) + 1,
          },
        },
      };
    }

    return {
      driverId: e.driver.id,
      driverName,
      vehicleId: e.vehicle?.id ?? null,
      plateNumber: e.vehicle?.plateNumber ?? null,
      eligible: eligibleNow,
      blockers: e.blockers,
      score: scored?.score ?? null,
      breakdown: scored?.breakdown ?? null,
      reasons: scored?.reasons ?? [],
      locationKnown: !!e.position,
      distanceToPickupKm: e.pickupKm === null ? null : round1(e.pickupKm),
      etaToPickupMin: e.pickupMin,
      deliveryDistanceKm: round1(deliveryLeg!.distanceKm),
      deliveryDurationMin: e.deliveryMin,
      // Extra driving to reach the pickup, on top of the delivery itself
      additionalDistanceKm: e.pickupKm === null ? null : round1(e.pickupKm),
      totalDistanceKm: e.pickupKm === null ? null : round1(e.pickupKm + deliveryLeg!.distanceKm),
      estimatedDeliveryAt: e.arrivalAt.toISOString(),
      deadlineSlackMin: e.slackMin,
      meetsDeadline: e.slackMin === null ? null : e.slackMin >= 0,
      estimatedRoute: !!(deliveryLeg!.straight || e.approach?.straight),
      capacity: { vehicleKg: e.vehicle?.capacityKg ?? null, loadKg: order.weightKg, fits: e.vehicle ? !order.weightKg || e.vehicle.capacityKg >= order.weightKg : false },
      workload: { activeDeliveries: activeByDriver.get(e.driver.id) ?? 0, completedLast24h: doneByDriver.get(e.driver.id) ?? 0 },
      impact,
    };
  });

  // Best: highest score among options that are eligible and expected to meet the deadline
  const choices = candidates
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.eligible && c.meetsDeadline !== false)
    .sort((a, b) => (b.c.score ?? 0) - (a.c.score ?? 0) || a.c.etaToPickupMin - b.c.etaToPickupMin);

  const warnings: string[] = [];
  if (deadline && deadline.getTime() < now) warnings.push('The delivery deadline has already passed.');
  else if (choices.length === 0 && candidates.some((c) => c.eligible)) warnings.push('No eligible option is expected to meet the deadline.');
  if (candidates.every((c) => !c.eligible)) warnings.push('None of these candidates can be assigned right now.');
  if (candidates.some((c) => c.estimatedRoute)) warnings.push('Routing is unavailable for some legs, so those times are straight-line estimates.');

  return {
    simulatedAt: new Date(now).toISOString(),
    readOnly: true as const,
    order: {
      id: order.id, orderNumber: order.orderNumber, customerName: order.customerName, priority: order.priority,
      weightKg: order.weightKg, scheduledAt: deadline,
      pickupAddress: order.pickupAddress, deliveryAddress: order.deliveryAddress,
      directDistanceKm: round1(distanceKm(pickup, dropoff)),
    },
    bestIndex: choices[0]?.i ?? null,
    candidates,
    warnings,
    note: 'Simulation only. No order, driver, vehicle or dispatch was changed.',
  };
}
