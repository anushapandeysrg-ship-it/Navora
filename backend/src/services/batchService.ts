// Smart delivery batching. The engine only PROPOSES batches. Nothing is dispatched until
// a manager approves, and approval re-checks everything inside one transaction.
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { logger } from '../utils/logger.js';
import { Point } from '../utils/geo.js';
import { emitToOrg } from '../sockets/index.js';
import { ASSIGNABLE, buildPairs, eligible, positionOf } from './dispatchService.js';
import { clusterPoints, evaluate, packOrders, separateTrips, sequenceStops, BatchOrder, Plan } from './batching.js';
import { rankCandidates } from './matching.js';
import { recordStatus } from './orderHistory.js';
import { planMultiStop } from './routing.js';

type Pair = ReturnType<typeof buildPairs>[number];

export interface BatchParams {
  /** Pickups within this distance of each other can share a batch */
  pickupKm: number;
  /** Drop-offs within this distance of each other can share a batch */
  dropoffKm: number;
  maxOrders: number;
  /** A batch must save at least this much distance */
  minSavingPct: number;
}
export const DEFAULT_PARAMS: BatchParams = { pickupKm: 5, dropoffKm: 4, maxOrders: 5, minSavingPct: 10 };

const toOrder = (o: {
  id: string; orderNumber: string; priority: string; weightKg: number | null; scheduledAt: Date | null;
  pickupLongitude: number; pickupLatitude: number; deliveryLongitude: number; deliveryLatitude: number;
}): BatchOrder => ({
  id: o.id, orderNumber: o.orderNumber, priority: o.priority, weightKg: o.weightKg, deadline: o.scheduledAt,
  pickup: [o.pickupLongitude, o.pickupLatitude], dropoff: [o.deliveryLongitude, o.deliveryLatitude],
});

// ---------------------------------------------------------------------------
// Grouping: PostGIS (ST_ClusterDBSCAN) first by pickup, then by drop-off within each pickup group.
// If the extension is missing, the same grouping is done in TypeScript.
// ---------------------------------------------------------------------------
export async function groupOrders(orders: BatchOrder[], pickupKm: number, dropoffKm: number) {
  if (orders.length === 0) return { groups: new Map<string, BatchOrder[]>(), engine: 'postgis' as const };
  const lng = orders.reduce((s, o) => s + o.pickup[0], 0) / orders.length;
  const lat = orders.reduce((s, o) => s + o.pickup[1], 0) / orders.length;
  // UTM zone of the area, so distances are in metres
  const epsg = (lat >= 0 ? 32600 : 32700) + Math.floor((lng + 180) / 6) + 1;
  let key = new Map<string, string>();
  let engine: 'postgis' | 'fallback' = 'postgis';
  try {
    const rows = await prisma.$queryRaw<{ id: string; g: string }[]>(Prisma.sql`
      WITH p AS (
        SELECT id,
          ST_Transform(ST_SetSRID(ST_MakePoint("deliveryLongitude", "deliveryLatitude"), 4326), ${epsg}::int) AS drop_geom,
          ST_ClusterDBSCAN(ST_Transform(ST_SetSRID(ST_MakePoint("pickupLongitude", "pickupLatitude"), 4326), ${epsg}::int),
                           eps := ${pickupKm * 1000}::float8, minpoints := 1) OVER () AS pc
        FROM orders WHERE id IN (${Prisma.join(orders.map((o) => o.id))})
      )
      SELECT id, pc::text || ':' || (ST_ClusterDBSCAN(drop_geom, eps := ${dropoffKm * 1000}::float8, minpoints := 1) OVER (PARTITION BY pc))::text AS g
      FROM p`);
    key = new Map(rows.map((r) => [r.id, r.g]));
    if (key.size !== orders.length) throw new Error('PostGIS returned an incomplete grouping');
  } catch (err) {
    logger.warn(`PostGIS grouping unavailable, grouping in code: ${(err as Error).message}`);
    engine = 'fallback';
    const pc = clusterPoints(orders.map((o) => ({ id: o.id, point: o.pickup })), pickupKm);
    key = new Map();
    for (const group of new Set(pc.values())) {
      const members = orders.filter((o) => pc.get(o.id) === group);
      const dc = clusterPoints(members.map((o) => ({ id: o.id, point: o.dropoff })), dropoffKm);
      for (const m of members) key.set(m.id, `${group}:${dc.get(m.id)}`);
    }
  }
  const groups = new Map<string, BatchOrder[]>();
  for (const o of orders) groups.set(key.get(o.id)!, [...(groups.get(key.get(o.id)!) ?? []), o]);
  return { groups, engine };
}

// ---------------------------------------------------------------------------
// Planning one batch
// ---------------------------------------------------------------------------
interface Proposal {
  orders: BatchOrder[];
  pair: Pair;
  plan: Plan;
  start: Point;
  initialKm: number;
  separate: ReturnType<typeof separateTrips>;
  dropped: { orderNumber: string; reason: string }[];
}

/** Sequences the orders. Orders that batching would make late (but were on time alone) are taken out. */
function planBatch(orders: BatchOrder[], pair: Pair, now: number): Proposal | { failed: string } {
  const dropped: Proposal['dropped'] = [];
  let current = orders;
  for (;;) {
    const first = current[0]!;
    const start: Point = pair.position ?? first.pickup;
    const { plan, initialKm } = sequenceStops(start, current, now);
    const separate = separateTrips(start, current, now);
    const worse = plan.lateOrders.filter((id) => !separate.lateOrders.includes(id));
    if (worse.length === 0) return { orders: current, pair, plan, start, initialKm, separate, dropped };
    if (current.length <= 2) return { failed: 'Batching would make a delivery miss its deadline' };
    const worst = plan.stops.filter((s) => worse.includes(s.orderId)).sort((a, b) => (a.slackMin ?? 0) - (b.slackMin ?? 0))[0]!;
    const out = current.find((o) => o.id === worst.orderId)!;
    dropped.push({ orderNumber: out.orderNumber, reason: 'Would miss its deadline in this batch' });
    current = current.filter((o) => o.id !== out.id);
  }
}

const savings = (p: Proposal) => ({
  km: Math.round((p.separate.km - p.plan.km) * 10) / 10,
  min: Math.round(p.separate.minutes - p.plan.minutes),
  pct: p.separate.km ? Math.round(((p.separate.km - p.plan.km) / p.separate.km) * 100) : 0,
});

async function toRecord(p: Proposal, params: BatchParams, engine: string) {
  const route = await planMultiStop([p.start, ...p.plan.stops.map((s) => s.point)]);
  const s = savings(p);
  const load = p.orders.reduce((sum, o) => sum + (o.weightKg ?? 0), 0);
  const reasons = [
    `${p.orders.length} orders with pickups within ${params.pickupKm} km and drop-offs within ${params.dropoffKm} km of each other`,
    `Load ${Math.round(load * 10) / 10} kg of ${p.pair.capacityKg} kg capacity`,
    `About ${s.km} km (${s.pct}%) and ${s.min} min less than ${p.orders.length} separate trips`,
    p.plan.lateOrders.length === 0 ? 'Every delivery with a deadline is expected on time' : `${p.plan.lateOrders.length} delivery(ies) expected late, as they would be on separate trips too`,
    ...(p.initialKm - p.plan.km > 0.05 ? [`Local improvement shortened the route by ${Math.round((p.initialKm - p.plan.km) * 10) / 10} km`] : []),
  ];
  return {
    batch: {
      driverId: p.pair.driverId, vehicleId: p.pair.vehicleId, loadKg: load, capacityKg: p.pair.capacityKg,
      distanceKm: Math.round(p.plan.km * 10) / 10, durationMin: p.plan.minutes,
      separateKm: Math.round(p.separate.km * 10) / 10, separateMin: Math.round(p.separate.minutes),
      routeEstimated: route.straight,
      summary: {
        engine, reasons, savings: s, params, driver: p.pair.name, plate: p.pair.plateNumber,
        warnings: [...(route.straight ? ['Routing is unavailable, so the map line is straight segments.'] : []), ...(!p.pair.position ? ['The vehicle location is unknown, so the route starts at the first pickup.'] : [])],
        path: route.coordinates, startPoint: p.start, dropped: p.dropped,
      } as unknown as Prisma.InputJsonValue,
    },
    stops: p.plan.stops.map((st) => ({
      orderId: st.orderId, type: st.type, sequence: st.sequence, latitude: st.point[1], longitude: st.point[0],
      etaMin: st.etaMin, deadlineAt: st.deadline, slackMin: st.slackMin,
    })),
  };
}

// ---------------------------------------------------------------------------
// Generate proposals
// ---------------------------------------------------------------------------
export async function generateBatches(organizationId: string, userId: string, input: Partial<BatchParams> = {}) {
  const params = { ...DEFAULT_PARAMS, ...input };
  const now = Date.now();
  const [rows, pool] = await Promise.all([
    prisma.order.findMany({ where: { organizationId, status: 'PENDING' }, orderBy: { scheduledAt: { sort: 'asc', nulls: 'last' } }, take: 200 }),
    eligible(organizationId),
  ]);
  const orders = rows.map(toOrder);
  const unbatched: { orderNumber: string; reason: string }[] = [];
  const { groups, engine } = await groupOrders(orders, params.pickupKm, params.dropoffKm);

  let remaining = buildPairs(null, pool);
  const maxCapacity = Math.max(0, ...remaining.map((p) => p.capacityKg));
  const proposals: { proposal: Proposal }[] = [];

  const sizes = [...groups.values()].sort((a, b) => b.length - a.length);
  for (const group of sizes) {
    if (group.length < 2) {
      unbatched.push({ orderNumber: group[0]!.orderNumber, reason: 'No other pending order is close enough to share a trip' });
      continue;
    }
    const { bins, tooHeavy } = packOrders(group, maxCapacity, params.maxOrders);
    for (const o of tooHeavy) unbatched.push({ orderNumber: o.orderNumber, reason: `${o.weightKg} kg is more than any free vehicle can carry` });
    for (const bin of bins) {
      if (bin.orders.length < 2) {
        unbatched.push({ orderNumber: bin.orders[0]!.orderNumber, reason: 'Could not be paired with a nearby order within capacity' });
        continue;
      }
      const fits = remaining.filter((p) => p.capacityKg >= bin.load);
      const first = bin.orders[0]!;
      const [best] = rankCandidates(fits, { pickup: first.pickup, dropoff: first.dropoff, weightKg: bin.load, priority: 'NORMAL', deadline: bin.orders.find((o) => o.deadline)?.deadline ?? null }, now, pool.weights);
      const pair = best && fits.find((p) => p.driverId === best.driverId);
      if (!pair) {
        for (const o of bin.orders) unbatched.push({ orderNumber: o.orderNumber, reason: `No free driver and vehicle can carry ${Math.round(bin.load)} kg together` });
        continue;
      }
      const planned = planBatch(bin.orders, pair, now);
      if ('failed' in planned) {
        for (const o of bin.orders) unbatched.push({ orderNumber: o.orderNumber, reason: planned.failed });
        continue;
      }
      for (const d of planned.dropped) unbatched.push(d);
      const s = savings(planned);
      if (s.pct < params.minSavingPct) {
        for (const o of planned.orders) unbatched.push({ orderNumber: o.orderNumber, reason: `Batching saves only ${s.pct}% (minimum ${params.minSavingPct}%)` });
        continue;
      }
      remaining = remaining.filter((p) => p.driverId !== pair.driverId && p.vehicleId !== pair.vehicleId);
      proposals.push({ proposal: planned });
    }
  }

  const records: Awaited<ReturnType<typeof toRecord>>[] = [];
  for (const { proposal } of proposals) records.push(await toRecord(proposal, params, engine));

  // Old, undecided proposals are replaced by the new ones
  const created = await prisma.$transaction(async (tx) => {
    await tx.deliveryBatch.updateMany({ where: { organizationId, status: 'PROPOSED' }, data: { status: 'CANCELLED', decisionNote: 'Replaced by a newer proposal', decidedAt: new Date() } });
    const out = [];
    for (const r of records) {
      out.push(await tx.deliveryBatch.create({
        data: { organizationId, createdById: userId, ...r.batch, stops: { create: r.stops.map((s) => ({ ...s, organizationId })) } },
        select: { id: true },
      }));
    }
    return out;
  });
  return { engine, params, created: created.length, batches: await listBatches(organizationId, 'PROPOSED'), unbatched };
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------
export async function listBatches(organizationId: string, status?: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'CANCELLED') {
  const batches = await prisma.deliveryBatch.findMany({
    where: { organizationId, ...(status && { status }) },
    orderBy: { createdAt: 'desc' }, take: status ? 50 : 30,
    include: { stops: { orderBy: { sequence: 'asc' } } },
  });
  const orderIds = [...new Set(batches.flatMap((b) => b.stops.map((s) => s.orderId)))];
  const [orders, drivers, vehicles] = await Promise.all([
    prisma.order.findMany({ where: { organizationId, id: { in: orderIds } }, select: { id: true, orderNumber: true, customerName: true, weightKg: true, priority: true, scheduledAt: true, pickupAddress: true, deliveryAddress: true, status: true } }),
    prisma.driver.findMany({ where: { organizationId, id: { in: batches.flatMap((b) => (b.driverId ? [b.driverId] : [])) } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.vehicle.findMany({ where: { organizationId, id: { in: batches.flatMap((b) => (b.vehicleId ? [b.vehicleId] : [])) } }, select: { id: true, plateNumber: true } }),
  ]);
  return batches.map((b) => {
    const { summary, stops, ...rest } = b;
    const s = summary as unknown as { reasons: string[]; savings: { km: number; min: number; pct: number }; warnings: string[]; path: Point[]; engine: string; dropped: unknown[] };
    const driver = drivers.find((d) => d.id === b.driverId);
    return {
      ...rest,
      driver: driver ? `${driver.firstName} ${driver.lastName}` : null,
      plateNumber: vehicles.find((v) => v.id === b.vehicleId)?.plateNumber ?? null,
      reasons: s.reasons, savings: s.savings, warnings: s.warnings, path: s.path, engine: s.engine,
      orders: [...new Map(stops.map((st) => [st.orderId, orders.find((o) => o.id === st.orderId)])).values()].filter(Boolean),
      stops: stops.map((st) => ({ ...st, orderNumber: orders.find((o) => o.id === st.orderId)?.orderNumber ?? '' })),
    };
  });
}

export async function getBatch(organizationId: string, id: string) {
  const [batch] = (await listBatches(organizationId)).filter((b) => b.id === id);
  if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
  return batch;
}

// ---------------------------------------------------------------------------
// Edit (managers): remove orders, or change the driver or vehicle. The route is planned again.
// ---------------------------------------------------------------------------
export async function editBatch(
  organizationId: string, userId: string, id: string,
  input: { driverId?: string; vehicleId?: string; removeOrderIds?: string[] }
) {
  const batch = await prisma.deliveryBatch.findFirst({ where: { id, organizationId }, include: { stops: true } });
  if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
  if (batch.status !== 'PROPOSED') throw new AppError('Only proposed batches can be edited', 409, 'NOT_PROPOSED');

  const keepIds = [...new Set(batch.stops.map((s) => s.orderId))].filter((o) => !input.removeOrderIds?.includes(o));
  if (keepIds.length < 2) throw new AppError('A batch needs at least two orders. Reject it instead.', 409, 'TOO_FEW_ORDERS');
  const rows = await prisma.order.findMany({ where: { organizationId, id: { in: keepIds } } });
  if (rows.some((o) => o.status !== 'PENDING')) throw new AppError('An order in this batch is no longer pending. Generate new proposals.', 409, 'ORDER_CHANGED');
  const orders = rows.map(toOrder);

  const pool = await eligible(organizationId);
  const load = orders.reduce((s, o) => s + (o.weightKg ?? 0), 0);
  const driverId = input.driverId ?? batch.driverId;
  let pair = buildPairs(load, pool).find((p) => p.driverId === driverId);
  if (input.vehicleId) {
    const v = pool.vehicles.find((x) => x.id === input.vehicleId);
    const d = pool.drivers.find((x) => x.id === driverId);
    if (!v || !d) throw new AppError('That driver or vehicle is not available', 409, 'NOT_AVAILABLE');
    pair = { driverId: d.id, name: `${d.firstName} ${d.lastName}`, vehicleId: v.id, plateNumber: v.plateNumber, capacityKg: v.capacityKg, position: positionOf(v), totalDeliveries: d.totalDeliveries, onTimeDeliveries: d.onTimeDeliveries, recentAssignments: pool.recent.get(d.id) ?? 0 };
  }
  if (!pair) throw new AppError('That driver has no free vehicle that can carry this load', 409, 'NOT_AVAILABLE');
  if (pair.capacityKg < load) throw new AppError(`${pair.plateNumber} carries ${pair.capacityKg} kg, the load is ${Math.round(load)} kg`, 409, 'OVER_CAPACITY');

  const planned = planBatch(orders, pair, Date.now());
  if ('failed' in planned) throw new AppError(planned.failed, 409, 'DEADLINE_RISK');
  const previous = batch.summary as unknown as { engine: string; params: BatchParams };
  const record = await toRecord(planned, previous.params ?? DEFAULT_PARAMS, previous.engine);
  await prisma.$transaction(async (tx) => {
    await tx.deliveryBatchStop.deleteMany({ where: { batchId: id } });
    await tx.deliveryBatch.update({
      where: { id },
      data: { ...record.batch, stops: { create: record.stops.map((s) => ({ ...s, organizationId })) } },
    });
    await tx.auditLog.create({
      data: { organizationId, userId, action: 'UPDATE', entityType: 'DeliveryBatch', entityId: id, newData: { edited: true, removed: input.removeOrderIds ?? [], driverId: pair!.driverId, vehicleId: pair!.vehicleId } },
    });
  });
  return getBatch(organizationId, id);
}

export async function rejectBatch(organizationId: string, userId: string, id: string, note?: string) {
  const res = await prisma.deliveryBatch.updateMany({
    where: { id, organizationId, status: 'PROPOSED' },
    data: { status: 'REJECTED', decidedById: userId, decidedAt: new Date(), decisionNote: note ?? null },
  });
  if (!res.count) {
    const exists = await prisma.deliveryBatch.findFirst({ where: { id, organizationId }, select: { id: true } });
    throw exists ? new AppError('This batch was already decided', 409, 'NOT_PROPOSED') : new AppError('Batch not found', 404, 'NOT_FOUND');
  }
  await prisma.auditLog.create({ data: { organizationId, userId, action: 'UPDATE', entityType: 'DeliveryBatch', entityId: id, newData: { decision: 'REJECTED', note: note ?? null } } });
  return getBatch(organizationId, id);
}

// ---------------------------------------------------------------------------
// Approve: validates again, then creates one dispatch per order in a single transaction.
// One route (on the dispatch of the last delivery) carries the whole trip.
// ---------------------------------------------------------------------------
export async function approveBatch(organizationId: string, userId: string, id: string) {
  const batch = await prisma.deliveryBatch.findFirst({ where: { id, organizationId }, include: { stops: { orderBy: { sequence: 'asc' } } } });
  if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
  if (batch.status !== 'PROPOSED' || !batch.driverId || !batch.vehicleId) throw new AppError('Only proposed batches can be approved', 409, 'NOT_PROPOSED');
  const { driverId, vehicleId } = batch;

  const orderIds = [...new Set(batch.stops.map((s) => s.orderId))];
  const rows = await prisma.order.findMany({ where: { organizationId, id: { in: orderIds } } });
  const stale = () => new AppError('An order, the driver or the vehicle changed since this was proposed. Generate new proposals.', 409, 'NOT_AVAILABLE');
  if (rows.length !== orderIds.length || rows.some((o) => o.status !== 'PENDING')) throw stale();

  const pool = await eligible(organizationId);
  const driver = pool.drivers.find((d) => d.id === driverId);
  const vehicle = pool.vehicles.find((v) => v.id === vehicleId);
  if (!driver || !vehicle) throw stale();
  const load = rows.reduce((s, o) => s + (o.weightKg ?? 0), 0);
  if (vehicle.capacityKg < load) throw new AppError(`${vehicle.plateNumber} cannot carry ${Math.round(load)} kg`, 409, 'OVER_CAPACITY');

  // Re-plan with current positions and fresh times; the route is drawn along real roads
  const orders = rows.map(toOrder);
  const seq = batch.stops.map((s) => ({ orderId: s.orderId, type: s.type as 'PICKUP' | 'DELIVERY', point: [s.longitude, s.latitude] as Point }));
  const start = positionOf(vehicle) ?? seq[0]!.point;
  const plan = evaluate(start, seq, orders, Date.now());
  const road = await planMultiStop([start, ...seq.map((s) => s.point)]);
  const lastDelivery = [...plan.stops].reverse().find((s) => s.type === 'DELIVERY')!;
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.deliveryBatch.updateMany({ where: { id, organizationId, status: 'PROPOSED' }, data: { status: 'APPROVED', decidedById: userId, decidedAt: now } });
    if (!claimed.count) throw stale();
    // Another approval cannot reserve the same driver or vehicle
    if (await tx.dispatch.count({ where: { vehicleId, status: 'ACTIVE' } })) throw stale();
    if (vehicle.driverId !== driverId) {
      await tx.vehicle.updateMany({ where: { driverId }, data: { driverId: null, status: 'ACTIVE' } });
      await tx.vehicle.update({ where: { id: vehicleId }, data: { driverId, status: 'ASSIGNED' } });
    }
    const claimedDriver = await tx.driver.updateMany({ where: { id: driverId, status: { in: ASSIGNABLE } }, data: { status: 'ON_DELIVERY' } });
    if (!claimedDriver.count) throw stale();

    for (const o of rows) {
      const claimedOrder = await tx.order.updateMany({
        where: { id: o.id, status: 'PENDING' },
        data: { status: 'ASSIGNED', estimatedDuration: road.durationMin, estimatedDistance: road.distanceKm },
      });
      if (!claimedOrder.count) throw stale();
      const data = { driverId, vehicleId, createdById: userId, status: 'ACTIVE' as const, assignedAt: now, startedAt: now, aiAssisted: false, completedAt: null, cancelledAt: null, batchId: id };
      const dispatch = await tx.dispatch.upsert({ where: { orderId: o.id }, create: { organizationId, orderId: o.id, ...data }, update: data });
      if (o.id === lastDelivery.orderId) {
        const route = {
          status: 'ACTIVE' as const,
          geometryJson: {
            coordinates: road.coordinates, pickupFraction: 0, straight: road.straight,
            stops: plan.stops.map((s) => ({ orderId: s.orderId, type: s.type, fraction: s.fraction })),
          } as unknown as Prisma.InputJsonValue,
          distanceKm: road.distanceKm, durationMin: road.durationMin,
          startLatitude: start[1], startLongitude: start[0], endLatitude: lastDelivery.point[1], endLongitude: lastDelivery.point[0],
          startedAt: now, completedAt: null,
        };
        await tx.route.upsert({ where: { dispatchId: dispatch.id }, create: { organizationId, dispatchId: dispatch.id, ...route }, update: route });
      }
      await tx.auditLog.create({
        data: {
          organizationId, userId, action: 'DISPATCH_ASSIGN', entityType: 'Order', entityId: o.id,
          newData: { driverId, vehicleId, driver: `${driver.firstName} ${driver.lastName}`, plate: vehicle.plateNumber, via: 'batch', batchId: id },
        },
      });
    }
    await tx.auditLog.create({
      data: { organizationId, userId, action: 'UPDATE', entityType: 'DeliveryBatch', entityId: id, newData: { decision: 'APPROVED', orders: orderIds.length, driverId, vehicleId } },
    });
  });

  for (const o of rows) await recordStatus(o.id, 'ASSIGNED', userId, 'Assigned in a delivery batch');
  emitToOrg(organizationId, 'dispatch:changed');
  return getBatch(organizationId, id);
}
