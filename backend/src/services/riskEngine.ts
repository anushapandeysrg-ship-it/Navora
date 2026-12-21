// Explainable delivery risk scoring. Pure rules, no database and no AI: the same
// input always gives the same score, and every point can be traced to a factor.
//
//   deadline 35 + assignment 15 + driver record 10 + vehicle 10
//   + priority/load 10 + distance 10 + backlog 10 = 100
//
// Not modelled (no data source): live traffic, weather, driver breaks.

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export const LEVELS: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

/** Minutes a waiting order is assumed to wait when no driver can take it right now */
export const NO_DRIVER_WAIT_MIN = 45;
export const OVERDUE_FLOOR = 85;

export interface RiskInput {
  now: number;
  status: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  fragile: boolean;
  weightKg: number | null;
  deadline: Date | null;
  assigned: boolean;
  pickedUp: boolean;
  /** Minutes left to deliver: remaining route time when dispatched, best candidate estimate when waiting. Null when nobody can take it. */
  remainingMin: number | null;
  /** Whole trip minutes, used to size the deadline cushion */
  tripMin: number;
  remainingKm: number;
  /** Idle drivers with a vehicle that fits (waiting orders only) */
  eligibleDrivers: number;
  /** On-time rate of the assigned driver, or of the best candidate */
  driverOnTimeRate: number | null;
  vehicle: { inMaintenance: boolean; capacityKg: number; maintenanceDueAt: Date | null } | null;
  pendingOrders: number;
  idleDrivers: number;
  routeEstimated: boolean;
}

export interface RiskFactor {
  key: string;
  label: string;
  points: number;
  max: number;
  detail: string;
}

export interface RiskResult {
  score: number;
  level: RiskLevel;
  breakdown: RiskFactor[];
  reasons: string[];
  actions: string[];
  slackMin: number | null;
  projectedArrivalAt: Date;
}

export const levelOf = (score: number): RiskLevel =>
  score >= 80 ? 'CRITICAL' : score >= 60 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW';

/** True when `level` is at or above `threshold` */
export const atLeast = (level: RiskLevel, threshold: RiskLevel) => LEVELS.indexOf(level) >= LEVELS.indexOf(threshold);

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const r1 = (n: number) => Math.round(n * 10) / 10;

export function assessRisk(i: RiskInput): RiskResult {
  const factors: RiskFactor[] = [];
  const add = (key: string, label: string, max: number, points: number, detail: string) =>
    factors.push({ key, label, max, points: r1(clamp(points, 0, max)), detail });

  // 1. Deadline: how much time is left after the expected remaining trip
  const waiting = !i.assigned;
  const noDriver = waiting && i.remainingMin === null;
  const remaining = i.remainingMin ?? i.tripMin + NO_DRIVER_WAIT_MIN;
  const projectedArrivalAt = new Date(i.now + remaining * 60_000);
  let slackMin: number | null = null;
  if (i.deadline) {
    slackMin = Math.round((i.deadline.getTime() - projectedArrivalAt.getTime()) / 60_000);
    const cushion = Math.max(30, i.tripMin * 0.5);
    add('deadline', 'Deadline pressure', 35, 35 * clamp((2 * cushion - slackMin) / (3 * cushion)),
      slackMin < 0 ? `Expected ${-slackMin} min after the deadline` : `Expected ${slackMin} min before the deadline`);
  } else {
    add('deadline', 'Deadline pressure', 35, 0, 'No deadline set');
  }

  // 2. Assignment: waiting orders carry risk until a driver is on them
  if (i.status === 'DELAYED') add('assignment', 'Assignment status', 15, 8, 'Already marked delayed');
  else if (noDriver) add('assignment', 'Assignment status', 15, 15, 'No driver and vehicle can take it now');
  else if (waiting) add('assignment', 'Assignment status', 15, 6, 'Not yet assigned');
  else if (!i.pickedUp) add('assignment', 'Assignment status', 15, 3, 'Assigned, not picked up yet');
  else add('assignment', 'Assignment status', 15, 0, 'On the road');

  // 3. Driver record
  if (i.driverOnTimeRate === null) add('driver', 'Driver record', 10, 3, 'No delivery history for the driver');
  else add('driver', 'Driver record', 10, (1 - i.driverOnTimeRate) * 40, `${Math.round(i.driverOnTimeRate * 100)}% on-time record`);

  // 4. Vehicle health
  if (!i.vehicle) add('vehicle', 'Vehicle health', 10, 0, 'No vehicle yet');
  else if (i.vehicle.inMaintenance) add('vehicle', 'Vehicle health', 10, 10, 'Vehicle is in maintenance');
  else if (i.vehicle.maintenanceDueAt && i.vehicle.maintenanceDueAt.getTime() < i.now) add('vehicle', 'Vehicle health', 10, 8, 'Vehicle service is overdue');
  else if (i.vehicle.maintenanceDueAt && i.vehicle.maintenanceDueAt.getTime() - i.now <= 3 * 86_400_000) add('vehicle', 'Vehicle health', 10, 4, 'Vehicle service is due within 3 days');
  else if (i.vehicle.maintenanceDueAt && i.vehicle.maintenanceDueAt.getTime() - i.now <= 7 * 86_400_000) add('vehicle', 'Vehicle health', 10, 2, 'Vehicle service is due within a week');
  else add('vehicle', 'Vehicle health', 10, 0, 'Vehicle in good order');

  // 5. Sensitivity: priority, fragile goods, and a nearly full vehicle
  const base = { URGENT: 6, HIGH: 4, NORMAL: 2, LOW: 0 }[i.priority];
  const full = !!(i.vehicle && i.weightKg && i.weightKg / i.vehicle.capacityKg >= 0.9);
  add('sensitivity', 'Priority and load', 10, base + (i.fragile ? 2 : 0) + (full ? 2 : 0),
    [`${i.priority.toLowerCase()} priority`, i.fragile && 'fragile goods', full && 'vehicle nearly full'].filter(Boolean).join(', '));

  // 6. Distance still to cover; unverified routes add a little uncertainty
  add('distance', 'Distance left', 10, Math.min(10, (i.remainingKm / 25) * 10) + (i.routeEstimated ? 1 : 0),
    `${r1(i.remainingKm)} km to go${i.routeEstimated ? ' (straight-line estimate)' : ''}`);

  // 7. Backlog: many waiting orders for few idle drivers
  add('backlog', 'Backlog pressure', 10, waiting ? 10 * clamp(i.pendingOrders / (i.idleDrivers + 1) / 4) : 0,
    waiting ? `${i.pendingOrders} waiting orders, ${i.idleDrivers} idle drivers` : 'Not applicable once assigned');

  let score = Math.round(factors.reduce((sum, f) => sum + f.points, 0));
  const overdue = !!i.deadline && i.deadline.getTime() < i.now;
  if (overdue && score < OVERDUE_FLOOR) {
    factors.push({ key: 'overdue', label: 'Deadline passed', max: 100, points: OVERDUE_FLOOR - score, detail: `A passed deadline is at least ${OVERDUE_FLOOR}` });
    score = OVERDUE_FLOOR;
  }
  score = Math.min(100, score);

  const significant = [...factors].filter((f) => f.points >= f.max * 0.5 && f.points > 0).sort((a, b) => b.points - a.points);
  const reasons = significant.length ? significant.map((f) => f.detail) : ['No significant risk factors'];

  const actions: string[] = [];
  const has = (key: string) => significant.some((f) => f.key === key);
  if (noDriver) actions.push('Free up a driver or vehicle, or add capacity');
  else if (waiting) actions.push('Assign a driver now (compare options in the What-if simulator)');
  if (has('deadline') || overdue) actions.push('Warn the customer and agree a new delivery time');
  if (has('vehicle')) actions.push('Switch to a vehicle that is not due for service');
  if (has('driver') && !i.assigned) actions.push('Prefer a driver with a stronger on-time record');
  if (has('distance') && i.assigned) actions.push('Check the route on Live Fleet for a faster option');
  if (has('backlog')) actions.push('Clear the waiting queue, starting with the earliest deadlines');
  if (i.assigned && has('assignment') && !i.pickedUp) actions.push('Confirm the driver is heading to the pickup');

  return {
    score, level: levelOf(score), breakdown: factors, reasons,
    actions: actions.length ? actions : ['No action needed'], slackMin, projectedArrivalAt,
  };
}
