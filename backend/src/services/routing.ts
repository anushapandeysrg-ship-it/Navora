// Road routes from an OSRM server, with a straight-line fallback if it is unreachable.
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { distanceKm, Point } from '../utils/geo.js';

export interface PlannedRoute {
  coordinates: Point[];
  distanceKm: number;
  durationMin: number;
  /** Share of the distance covered when the pickup is reached */
  pickupFraction: number;
  /** True when this is an estimate rather than a road route */
  straight: boolean;
}

const CITY_KMH = 22;

export async function planRoute(from: Point, pickup: Point, dropoff: Point): Promise<PlannedRoute> {
  const stops = [from, pickup, dropoff];
  try {
    const url = `${env.OSRM_BASE_URL}/route/v1/driving/${stops.map((p) => p.join(',')).join(';')}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const route = ((await res.json()) as {
      routes?: { distance: number; duration: number; legs: { distance: number }[]; geometry: { coordinates: Point[] } }[];
    }).routes?.[0];
    if (!route) throw new Error(`no route (HTTP ${res.status})`);
    return {
      coordinates: route.geometry.coordinates,
      distanceKm: route.distance / 1000,
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      pickupFraction: route.distance ? (route.legs[0]?.distance ?? 0) / route.distance : 0,
      straight: false,
    };
  } catch (err) {
    logger.warn(`Routing unavailable, using straight lines: ${(err as Error).message}`);
    const first = distanceKm(from, pickup);
    const total = first + distanceKm(pickup, dropoff);
    return {
      coordinates: stops,
      distanceKm: total,
      durationMin: Math.max(1, Math.round((total / CITY_KMH) * 60)),
      pickupFraction: total ? first / total : 0,
      straight: true,
    };
  }
}
