// Explains dispatch recommendations. Nothing here decides anything: it turns the
// deterministic eligibility checks and score into a structured, readable account,
// and reports how recommendations and overrides are spread across drivers.
import { prisma } from '../config/database.js';
import { ASSIGNABLE, eligible, FAIRNESS_DAYS, findDispatchable, rank, rejectedDrivers } from './dispatchService.js';
import { DEFAULT_WEIGHTS, DispatchWeights, effectiveWeights } from './matching.js';

export interface Check {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

interface DriverLike { isActive: boolean; status: string }
interface VehicleLike { status: string; isActive: boolean; capacityKg: number; plateNumber: string }

/** Hard rules. A driver and vehicle must pass every one before any scoring happens. */
export function eligibilityChecks(driver: DriverLike, vehicle: VehicleLike | null, vehicleBusy: boolean, weightKg: number | null): Check[] {
  const status = driver.status.toLowerCase().replace(/_/g, ' ');
  return [
    { key: 'driver_active', label: 'Driver account is active', passed: driver.isActive, detail: driver.isActive ? 'Active' : 'Driver is deactivated' },
    {
      key: 'driver_available', label: 'Driver is free to take work', passed: (ASSIGNABLE as string[]).includes(driver.status),
      detail: (ASSIGNABLE as string[]).includes(driver.status) ? `Driver is ${status}` : `Driver is ${status}, not available`,
    },
    { key: 'vehicle_assigned', label: 'A vehicle is available', passed: !!vehicle, detail: vehicle ? vehicle.plateNumber : 'No free vehicle for this driver' },
    {
      key: 'vehicle_in_service', label: 'Vehicle is in service', passed: !!vehicle && vehicle.isActive && vehicle.status !== 'IN_MAINTENANCE',
      detail: !vehicle ? 'No vehicle' : vehicle.status === 'IN_MAINTENANCE' ? `${vehicle.plateNumber} is in maintenance` : 'In service',
    },
    {
      key: 'vehicle_free', label: 'Vehicle is not on another delivery', passed: !!vehicle && !vehicleBusy,
      detail: vehicleBusy ? `${vehicle?.plateNumber} is on another delivery` : 'Free',
    },
    {
      key: 'capacity', label: 'Vehicle can carry the load', passed: !!vehicle && (!weightKg || vehicle.capacityKg >= weightKg),
      detail: !vehicle ? 'No vehicle' : weightKg ? `${weightKg} kg load, ${vehicle.capacityKg} kg capacity` : `No weight set, ${vehicle.capacityKg} kg capacity`,
    },
  ];
}

const LABELS: Record<keyof DispatchWeights, string> = {
  distance: 'Distance to pickup', record: 'On-time record', capacity: 'Vehicle fit', deadline: 'Deadline', fairness: 'Workload balance',
};
const KEYS = Object.keys(LABELS) as (keyof DispatchWeights)[];

export async function explainDispatch(organizationId: string, orderId: string) {
  const { order } = await findDispatchable(organizationId, orderId);
  const [pool, rejected, drivers, busy] = await Promise.all([
    eligible(organizationId),
    rejectedDrivers(organizationId, orderId),
    prisma.driver.findMany({ where: { organizationId, isActive: true }, include: { vehicle: true }, orderBy: { firstName: 'asc' } }),
    prisma.dispatch.findMany({ where: { organizationId, status: 'ACTIVE' }, select: { vehicleId: true } }),
  ]);
  const busyIds = new Set(busy.map((b) => b.vehicleId));
  const urgent = order.priority === 'URGENT' || order.priority === 'HIGH';
  const ranking = rank(order, pool);
  const best = ranking[0];

  const candidates = ranking.map((c, index) => {
    const driver = drivers.find((d) => d.id === c.driverId)!;
    const vehicle = pool.vehicles.find((v) => v.id === c.vehicleId) ?? null;
    const w = c.weights;
    const factors = KEYS.map((key) => ({
      key, label: LABELS[key], weight: w[key], points: c.breakdown[key],
      detail: factorDetail(key, c, order.weightKg),
    }));
    const gaps = best ? factors.map((f) => ({ key: f.key, label: f.label, diff: f.points - best.breakdown[f.key as keyof typeof best.breakdown] })) : [];
    const worst = [...gaps].sort((a, b) => a.diff - b.diff)[0];
    const ranked = factors.filter((f) => f.weight > 0);
    const strongest = [...ranked].sort((a, b) => b.points / b.weight - a.points / a.weight)[0];
    const weakest = [...ranked].sort((a, b) => a.points / a.weight - b.points / b.weight)[0];
    return {
      rank: index + 1,
      driverId: c.driverId, name: c.name, vehicleId: c.vehicleId, plateNumber: c.plateNumber,
      score: c.score, behindBest: best ? best.score - c.score : 0,
      rejected: rejected.has(c.driverId),
      eligibility: { passed: true, checks: eligibilityChecks(driver, vehicle, busyIds.has(c.vehicleId), order.weightKg) },
      factors,
      strengths: ranked.filter((f) => f.points >= f.weight * 0.8).map((f) => f.detail),
      concerns: ranked.filter((f) => f.points <= f.weight * 0.4).map((f) => f.detail),
      summary:
        `${index === 0 ? 'Best match' : `Ranked #${index + 1}`}: ${c.name} scores ${c.score}/100. ` +
        (strongest ? `Strongest on ${strongest.label.toLowerCase()}. ` : '') +
        (index > 0 && worst && worst.diff < 0 ? `Behind #1 mainly on ${worst.label.toLowerCase()} (${worst.diff} points).` : weakest && weakest.points < weakest.weight ? `Weakest on ${weakest.label.toLowerCase()}.` : ''),
      reasons: c.reasons,
    };
  });

  const rankedIds = new Set(ranking.map((c) => c.driverId));
  const excluded = drivers.filter((d) => !rankedIds.has(d.id)).map((driver) => {
    // The vehicle this driver would get: their own, or the smallest free one that fits
    const spare = pool.vehicles.filter((v) => !v.driverId && (!order.weightKg || v.capacityKg >= order.weightKg)).sort((a, b) => a.capacityKg - b.capacityKg)[0];
    const vehicle = driver.vehicle ?? spare ?? null;
    const checks = eligibilityChecks(driver, vehicle, !!vehicle && busyIds.has(vehicle.id), order.weightKg);
    // Without a vehicle the other vehicle checks say nothing new
    const failed = checks.filter((c) => !c.passed && (vehicle || !c.key.startsWith('vehicle_') || c.key === 'vehicle_assigned') && (vehicle || c.key !== 'capacity'));
    return {
      driverId: driver.id, name: `${driver.firstName} ${driver.lastName}`,
      reason: failed[0]?.detail ?? 'Not recommended',
      failed: failed.map((c) => c.detail), checks,
    };
  });

  return {
    order: { id: order.id, orderNumber: order.orderNumber, priority: order.priority, weightKg: order.weightKg, deadline: order.scheduledAt },
    weights: { configured: pool.weights, effective: effectiveWeights(pool.weights, urgent), priorityShift: urgent, usingDefaults: KEYS.every((k) => pool.weights[k] === DEFAULT_WEIGHTS[k]) },
    candidates, excluded,
    rule: 'Hard eligibility is checked first. Only drivers who pass every check are scored. The score is computed by fixed backend rules, and a manager decides.',
    generatedAt: new Date().toISOString(),
  };
}

function factorDetail(key: keyof DispatchWeights, c: ReturnType<typeof rank>[number], weightKg: number | null) {
  const r = c.raw;
  switch (key) {
    case 'distance': return r.km === null ? 'Location unknown, treated as 15 km away' : `${c.distanceKm} km from pickup, about ${r.toPickupMin} min`;
    case 'record': return `${c.onTimeRate}% of past deliveries on time`;
    case 'capacity': return weightKg ? `${weightKg} kg load in a ${c.capacityKg} kg vehicle` : `${c.capacityKg} kg vehicle, no load weight set`;
    case 'deadline': return c.meetsDeadline === null ? 'No deadline, full points' : c.meetsDeadline ? 'Expected to meet the deadline' : 'Likely to miss the deadline';
    case 'fairness': return `${r.recent} assignment${r.recent === 1 ? '' : 's'} in the last ${FAIRNESS_DAYS} days`;
  }
}

/** How assignments and manager overrides are spread over drivers. Informational, never changes scores. */
export async function getFairness(organizationId: string, days = FAIRNESS_DAYS) {
  const since = new Date(Date.now() - days * 86_400_000);
  const [drivers, dispatches, logs, org] = await Promise.all([
    prisma.driver.findMany({ where: { organizationId, isActive: true }, select: { id: true, firstName: true, lastName: true } }),
    prisma.dispatch.groupBy({
      by: ['driverId'], where: { organizationId, status: { not: 'CANCELLED' }, assignedAt: { gte: since } }, _count: { _all: true },
    }),
    prisma.auditLog.findMany({
      where: { organizationId, action: 'DISPATCH_ASSIGN', createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' }, select: { entityId: true, newData: true, createdAt: true },
    }),
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { dispatchWeights: true } }),
  ]);
  const counts = new Map(dispatches.map((d) => [d.driverId, d._count._all]));
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const expected = drivers.length ? 1 / drivers.length : 0;
  const perDriver = drivers
    .map((d) => {
      const n = counts.get(d.id) ?? 0;
      const share = total ? n / total : 0;
      return { driverId: d.id, name: `${d.firstName} ${d.lastName}`, assignments: n, sharePct: Math.round(share * 100), expectedPct: Math.round(expected * 100), deviationPct: Math.round((share - expected) * 100) };
    })
    .sort((a, b) => b.assignments - a.assignments);

  type Decision = { followedTop?: boolean; overrideReason?: string | null; recommendedDriverId?: string | null };
  const decisions = logs.flatMap((l) => {
    const d = (l.newData as { decision?: Decision; driver?: string } | null);
    return d?.decision ? [{ ...d.decision, entityId: l.entityId ?? '', at: l.createdAt, driver: d.driver }] : [];
  });
  const overrides = decisions.filter((d) => d.followedTop === false);
  const orderIds = overrides.slice(0, 10).map((o) => o.entityId);
  const orders = await prisma.order.findMany({ where: { organizationId, id: { in: orderIds } }, select: { id: true, orderNumber: true } });

  return {
    days, totalAssignments: total, perDriver,
    decisions: {
      total: decisions.length, followedTop: decisions.length - overrides.length, overridden: overrides.length,
      followedPct: decisions.length ? Math.round(((decisions.length - overrides.length) / decisions.length) * 100) : null,
      withReason: overrides.filter((o) => o.overrideReason).length,
      recentOverrides: overrides.slice(0, 10).map((o) => ({
        orderNumber: orders.find((x) => x.id === o.entityId)?.orderNumber ?? null, chosen: o.driver ?? null,
        reason: o.overrideReason ?? null, at: o.at,
      })),
    },
    fairnessWeight: (org.dispatchWeights as DispatchWeights | null)?.fairness ?? DEFAULT_WEIGHTS.fairness,
    note: 'Uneven shares are normal when drivers differ in location or availability. Raise the workload-balance weight to spread work more evenly.',
  };
}

