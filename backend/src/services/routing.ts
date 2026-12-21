// The only file that talks to the routing service (OSRM). If it is unreachable,
// a straight-line estimate is returned and marked as such. No live traffic data.
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { distanceKm, Point } from '../utils/geo.js';

export interface Leg {
  coordinates: Point[];
  distanceKm: number;
  durationMin: number;
  /** True when this is an estimate rather than a road route */
  straight: boolean;
}

const CITY_KMH = 22;

/** Road routes between two points, best first. Alternatives are not always available. */
export async function findLegs(from: Point, to: Point, alternatives = false): Promise<Leg[]> {
  try {
    const url = `${env.OSRM_BASE_URL}/route/v1/driving/${from.join(',')};${to.join(',')}?overview=simplified&geometries=geojson&alternatives=${alternatives}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const { routes } = (await res.json()) as {
      routes?: { distance: number; duration: number; geometry: { coordinates: Point[] } }[];
    };
    if (!routes?.length) throw new Error(`no route (HTTP ${res.status})`);
    return routes.map((r) => ({
      coordinates: r.geometry.coordinates,
      distanceKm: r.distance / 1000,
      durationMin: Math.max(1, Math.round(r.duration / 60)),
      straight: false,
    }));
  } catch (err) {
    logger.warn(`Routing unavailable, using straight lines: ${(err as Error).message}`);
    const km = distanceKm(from, to);
    return [{ coordinates: [from, to], distanceKm: km, durationMin: Math.max(1, Math.round((km / CITY_KMH) * 60)), straight: true }];
  }
}

/** Vehicle to pickup, then the chosen delivery route. */
export async function planRoute(from: Point, pickup: Point, dropoff: Point, option = 0) {
  const [[approach], options] = await Promise.all([findLegs(from, pickup), findLegs(pickup, dropoff, option > 0)]);
  const delivery = options[option] ?? options[0]!;
  const total = approach!.distanceKm + delivery.distanceKm;
  return {
    coordinates: [...approach!.coordinates, ...delivery.coordinates],
    distanceKm: total,
    durationMin: approach!.durationMin + delivery.durationMin,
    pickupFraction: total ? approach!.distanceKm / total : 0,
    straight: approach!.straight || delivery.straight,
  };
}

export interface MultiStopRoute {
  coordinates: Point[];
  distanceKm: number;
  durationMin: number;
  straight: boolean;
}

/** One road route through all points in order. Falls back to straight lines between them. */
export async function planMultiStop(points: Point[]): Promise<MultiStopRoute> {
  try {
    const url = `${env.OSRM_BASE_URL}/route/v1/driving/${points.map((p) => p.join(',')).join(';')}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const { routes } = (await res.json()) as { routes?: { distance: number; duration: number; geometry: { coordinates: Point[] } }[] };
    if (!routes?.length) throw new Error(`no route (HTTP ${res.status})`);
    const r = routes[0]!;
    return { coordinates: r.geometry.coordinates, distanceKm: r.distance / 1000, durationMin: Math.max(1, Math.round(r.duration / 60)), straight: false };
  } catch (err) {
    logger.warn(`Routing unavailable, using straight lines: ${(err as Error).message}`);
    const km = points.slice(1).reduce((sum, p, i) => sum + distanceKm(points[i]!, p), 0);
    return { coordinates: points, distanceKm: km, durationMin: Math.max(1, Math.round((km / CITY_KMH) * 60)), straight: true };
  }
}
