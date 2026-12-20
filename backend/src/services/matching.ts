// Deterministic, explainable driver and vehicle ranking. No AI is involved.
// Score out of 100: distance to pickup, on-time record, capacity fit and deadline.
import { OrderPriority } from '@prisma/client';
import { distanceKm, Point } from '../utils/geo.js';

/** Straight-line distance is scaled up to approximate roads, at city traffic speed. */
const ROAD_FACTOR = 1.3;
const CITY_KMH = 22;
export const estimateMinutes = (km: number) => Math.max(1, Math.round(((km * ROAD_FACTOR) / CITY_KMH) * 60));

export interface Candidate {
  driverId: string;
  name: string;
  vehicleId: string;
  plateNumber: string;
  capacityKg: number;
  position: Point | null;
  totalDeliveries: number;
  onTimeDeliveries: number;
}

export interface Job {
  pickup: Point;
  dropoff: Point;
  weightKg: number | null;
  priority: OrderPriority;
  deadline: Date | null;
}

export function rankCandidates(candidates: Candidate[], job: Job, now = Date.now()) {
  const urgent = job.priority === 'URGENT' || job.priority === 'HIGH';
  // Urgent work favours whoever is closest; otherwise track record counts for more
  const weight = urgent ? { distance: 60, record: 10 } : { distance: 45, record: 25 };

  return candidates
    .filter((c) => !job.weightKg || c.capacityKg >= job.weightKg)
    .map((c) => {
      const km = c.position ? distanceKm(c.position, job.pickup) : null;
      const onTime = c.totalDeliveries ? c.onTimeDeliveries / c.totalDeliveries : 0.8;
      const toPickupMin = estimateMinutes(km ?? 15);
      const totalMin = toPickupMin + estimateMinutes(distanceKm(job.pickup, job.dropoff));
      const meetsDeadline = job.deadline ? now + totalMin * 60_000 <= job.deadline.getTime() : null;
      // A vehicle far bigger than the load scores lower, keeping large ones free
      const fit = job.weightKg ? Math.min(1, 0.4 + (job.weightKg / c.capacityKg) * 2) : 0.7;

      const breakdown = {
        distance: Math.round((Math.max(0, 15 - (km ?? 15)) / 15) * weight.distance),
        record: Math.round(onTime * weight.record),
        capacity: Math.round(fit * 10),
        deadline: meetsDeadline === false ? 0 : 20,
      };
      const reasons = [
        km === null ? 'Current location unknown' : `${km.toFixed(1)} km from pickup, about ${toPickupMin} min`,
        `${Math.round(onTime * 100)}% of past deliveries on time`,
        job.weightKg ? `Carries ${job.weightKg} kg of ${c.capacityKg} kg capacity` : `Capacity ${c.capacityKg} kg`,
        meetsDeadline === null ? 'No delivery deadline' : meetsDeadline ? 'Expected to meet the deadline' : 'Likely to miss the deadline',
        ...(urgent ? ['Priority order, so distance counts for more'] : []),
      ];

      return {
        driverId: c.driverId,
        name: c.name,
        vehicleId: c.vehicleId,
        plateNumber: c.plateNumber,
        capacityKg: c.capacityKg,
        distanceKm: km === null ? null : Math.round(km * 10) / 10,
        etaToPickupMin: km === null ? null : toPickupMin,
        meetsDeadline,
        onTimeRate: Math.round(onTime * 100),
        score: breakdown.distance + breakdown.record + breakdown.capacity + breakdown.deadline,
        breakdown,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score);
}
