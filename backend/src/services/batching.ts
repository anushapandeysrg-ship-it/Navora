// Delivery batching: pure planning functions. No database, no AI.
//
// A batch is several orders carried by one vehicle on one multi-stop route. Every order
// has a PICKUP and a DELIVERY stop, and a pickup always comes before its delivery.
// Distances are straight-line x 1.3 (road factor) at 22 km/h, the same model as the
// rest of dispatch, so batched and separate plans are compared like for like.
import { distanceKm, Point } from '../utils/geo.js';
import { estimateMinutes } from './matching.js';

export interface BatchOrder {
  id: string;
  orderNumber: string;
  priority: string;
  weightKg: number | null;
  deadline: Date | null;
  pickup: Point;
  dropoff: Point;
}

export interface Stop {
  orderId: string;
  type: 'PICKUP' | 'DELIVERY';
  point: Point;
}

export interface PlannedStop extends Stop {
  sequence: number;
  /** Minutes after the route starts */
  etaMin: number;
  deadline: Date | null;
  /** Deadline minus arrival, deliveries with a deadline only */
  slackMin: number | null;
  /** Share of the route distance covered when this stop is reached (0 to 1) */
  fraction: number;
}

export interface Plan {
  stops: PlannedStop[];
  km: number;
  minutes: number;
  lateOrders: string[];
}

export const ROAD_FACTOR = 1.3;
/** A delivery with less slack than this is served before nearer stops */
export const URGENT_SLACK_MIN = 20;
/** Lateness is traded against distance: one minute late costs this many km */
export const LATE_KM_PER_MIN = 0.5;
const MAX_PASSES = 40;

const roadKm = (a: Point, b: Point) => distanceKm(a, b) * ROAD_FACTOR;

export function stopsFor(orders: BatchOrder[]): Stop[] {
  return orders.flatMap((o) => [
    { orderId: o.id, type: 'PICKUP' as const, point: o.pickup },
    { orderId: o.id, type: 'DELIVERY' as const, point: o.dropoff },
  ]);
}

/** A sequence is valid when every pickup comes before its own delivery. */
export function isValidSequence(seq: Stop[]) {
  const picked = new Set<string>();
  for (const s of seq) {
    if (s.type === 'PICKUP') picked.add(s.orderId);
    else if (!picked.has(s.orderId)) return false;
  }
  return true;
}

/** Times, distance and lateness of visiting the stops in this order, starting at `start`. */
export function evaluate(start: Point, seq: Stop[], orders: BatchOrder[], now: number): Plan {
  const deadlines = new Map(orders.map((o) => [o.id, o.deadline]));
  let pos = start;
  let km = 0;
  let minutes = 0;
  const raw = seq.map((s, i) => {
    const leg = roadKm(pos, s.point);
    km += leg;
    minutes += estimateMinutes(leg / ROAD_FACTOR) * (leg > 0 ? 1 : 0);
    pos = s.point;
    const deadline = s.type === 'DELIVERY' ? deadlines.get(s.orderId) ?? null : null;
    const slackMin = deadline ? Math.round((deadline.getTime() - (now + minutes * 60_000)) / 60_000) : null;
    return { ...s, sequence: i + 1, etaMin: Math.round(minutes), deadline, slackMin, cumKm: km };
  });
  const stops = raw.map(({ cumKm, ...s }) => ({ ...s, fraction: km ? cumKm / km : 1 }));
  return {
    stops, km, minutes: Math.round(minutes),
    lateOrders: stops.filter((s) => s.slackMin !== null && s.slackMin < 0).map((s) => s.orderId),
  };
}

/** Lower is better: distance plus a penalty for every minute a delivery is late. */
export function cost(plan: Plan) {
  const late = plan.stops.reduce((sum, s) => sum + (s.slackMin !== null && s.slackMin < 0 ? -s.slackMin : 0), 0);
  return plan.km + late * LATE_KM_PER_MIN;
}

/** Nearest stop next, but a delivery that is about to run out of time goes first. */
export function nearestNeighbour(start: Point, orders: BatchOrder[], now: number): Stop[] {
  const deadlines = new Map(orders.map((o) => [o.id, o.deadline]));
  const todo = stopsFor(orders);
  const picked = new Set<string>();
  const seq: Stop[] = [];
  let pos = start;
  let minutes = 0;
  while (todo.length) {
    const open = todo.filter((s) => s.type === 'PICKUP' || picked.has(s.orderId));
    const arrive = (s: Stop) => minutes + estimateMinutes(distanceKm(pos, s.point));
    const slack = (s: Stop) => {
      const d = s.type === 'DELIVERY' ? deadlines.get(s.orderId) : null;
      return d ? (d.getTime() - now) / 60_000 - arrive(s) : null;
    };
    const urgent = open.filter((s) => (slack(s) ?? Infinity) < URGENT_SLACK_MIN).sort((a, b) => slack(a)! - slack(b)!);
    const next = urgent[0] ?? open.sort((a, b) => distanceKm(pos, a.point) - distanceKm(pos, b.point))[0]!;
    minutes = arrive(next);
    pos = next.point;
    if (next.type === 'PICKUP') picked.add(next.orderId);
    seq.push(next);
    todo.splice(todo.indexOf(next), 1);
  }
  return seq;
}

/** Local search: move one stop elsewhere, or reverse a stretch, while it keeps the sequence valid and lowers the cost. */
export function improve(start: Point, seq: Stop[], orders: BatchOrder[], now: number) {
  let best = seq;
  let bestCost = cost(evaluate(start, best, orders, now));
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    const tries: Stop[][] = [];
    for (let i = 0; i < best.length; i++) {
      for (let j = 0; j < best.length; j++) {
        if (i === j) continue;
        const moved = best.slice();
        const [s] = moved.splice(i, 1);
        moved.splice(j, 0, s!); // relocate one stop
        tries.push(moved);
      }
      for (let j = i + 2; j <= best.length; j++) tries.push([...best.slice(0, i), ...best.slice(i, j).reverse(), ...best.slice(j)]); // 2-opt
    }
    for (const t of tries) {
      if (!isValidSequence(t)) continue;
      const c = cost(evaluate(start, t, orders, now));
      if (c < bestCost - 1e-9) {
        best = t;
        bestCost = c;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return best;
}

/** Nearest-neighbour start, then local improvement. Returns the plan and how much improvement helped. */
export function sequenceStops(start: Point, orders: BatchOrder[], now: number) {
  const initial = nearestNeighbour(start, orders, now);
  const before = evaluate(start, initial, orders, now);
  const plan = evaluate(start, improve(start, initial, orders, now), orders, now);
  return { plan, initialKm: before.km, improvedKm: Math.max(0, before.km - plan.km) };
}

/** The same orders as independent trips from the same start: start to pickup to drop-off, each. */
export function separateTrips(start: Point, orders: BatchOrder[], now: number) {
  let km = 0;
  let minutes = 0;
  const late: string[] = [];
  for (const o of orders) {
    const trip = roadKm(start, o.pickup) + roadKm(o.pickup, o.dropoff);
    const min = estimateMinutes(distanceKm(start, o.pickup)) + estimateMinutes(distanceKm(o.pickup, o.dropoff));
    km += trip;
    minutes += min;
    if (o.deadline && now + min * 60_000 > o.deadline.getTime()) late.push(o.id);
  }
  return { km, minutes, lateOrders: late };
}

/** Groups points that are within `epsKm` of each other, directly or through neighbours (same result as DBSCAN with minpoints 1). */
export function clusterPoints(points: { id: string; point: Point }[], epsKm: number): Map<string, number> {
  const group = new Map<string, number>();
  let next = 0;
  for (const p of points) {
    if (group.has(p.id)) continue;
    const queue = [p];
    group.set(p.id, next);
    while (queue.length) {
      const cur = queue.pop()!;
      for (const q of points) {
        if (!group.has(q.id) && distanceKm(cur.point, q.point) <= epsKm) {
          group.set(q.id, next);
          queue.push(q);
        }
      }
    }
    next++;
  }
  return group;
}

/** Fills bins in order, never beyond `capacityKg` or `maxOrders`. Orders that fit nowhere are returned separately. */
export function packOrders(orders: BatchOrder[], capacityKg: number, maxOrders: number) {
  const bins: { orders: BatchOrder[]; load: number }[] = [];
  const tooHeavy: BatchOrder[] = [];
  for (const o of orders) {
    const w = o.weightKg ?? 0;
    if (w > capacityKg) { tooHeavy.push(o); continue; }
    const bin = bins.find((b) => b.orders.length < maxOrders && b.load + w <= capacityKg);
    if (bin) { bin.orders.push(o); bin.load += w; } else bins.push({ orders: [o], load: w });
  }
  return { bins, tooHeavy };
}
