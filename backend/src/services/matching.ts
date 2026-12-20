// Deterministic driver ranking: mostly distance to pickup, partly on-time record.
import { distanceKm, Point } from '../utils/geo.js';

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

export function rankCandidates(candidates: Candidate[], pickup: Point, weightKg: number | null) {
  return candidates
    .filter((c) => !weightKg || c.capacityKg >= weightKg)
    .map((c) => {
      const km = c.position ? distanceKm(c.position, pickup) : null;
      const onTime = c.totalDeliveries ? c.onTimeDeliveries / c.totalDeliveries : 0.8;
      // Unknown position counts as far away
      const score = Math.round(Math.max(0, 100 - (km ?? 15) * 6) * 0.7 + onTime * 100 * 0.3);
      return {
        driverId: c.driverId,
        name: c.name,
        plateNumber: c.plateNumber,
        vehicleId: c.vehicleId,
        distanceKm: km === null ? null : Math.round(km * 10) / 10,
        onTimeRate: Math.round(onTime * 100),
        capacityKg: c.capacityKg,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);
}
