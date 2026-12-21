import apiClient from './api';

export interface ScenarioCounts {
  idleDrivers: number;
  freeVehicles: number;
  vehiclesOnDelivery: number;
  totalVehicles: number;
  waitingOrders: number;
  waitingWithFeasibleDriver: number;
  driverActiveDeliveries: number;
}

export interface SimCandidate {
  driverId: string;
  driverName: string;
  vehicleId: string | null;
  plateNumber: string | null;
  eligible: boolean;
  blockers: string[];
  score: number | null;
  breakdown: { distance: number; record: number; capacity: number; deadline: number } | null;
  reasons: string[];
  locationKnown: boolean;
  distanceToPickupKm: number | null;
  etaToPickupMin: number;
  deliveryDistanceKm: number;
  deliveryDurationMin: number;
  additionalDistanceKm: number | null;
  totalDistanceKm: number | null;
  estimatedDeliveryAt: string;
  deadlineSlackMin: number | null;
  meetsDeadline: boolean | null;
  estimatedRoute: boolean;
  capacity: { vehicleKg: number | null; loadKg: number | null; fits: boolean };
  workload: { activeDeliveries: number; completedLast24h: number };
  impact: {
    otherPendingOrders: number;
    affectedOrders: {
      orderNumber: string;
      customerName: string;
      change: 'no_option' | 'deadline_at_risk' | 'worse';
      before: { driver: string; score: number } | null;
      after: { driver: string; score: number } | null;
    }[];
    vehicleTakenFrom: string | null;
    activeDeliveriesAffected: number;
    scenario: { before: ScenarioCounts; after: ScenarioCounts };
  } | null;
}

export interface Simulation {
  simulatedAt: string;
  readOnly: true;
  order: { id: string; orderNumber: string; customerName: string; priority: string; weightKg: number | null; scheduledAt: string | null; directDistanceKm: number };
  bestIndex: number | null;
  candidates: SimCandidate[];
  warnings: string[];
  note: string;
}

export interface CandidateInput {
  driverId: string;
  vehicleId?: string;
}

export const simulationApi = {
  async simulate(orderId: string, candidates?: CandidateInput[]) {
    return (await apiClient.post('/dispatches/simulate', { orderId, candidates })).data.data as Simulation;
  },
  // Approval goes through the normal dispatch endpoint, which checks everything again
  async approve(orderId: string, c: SimCandidate) {
    await apiClient.post('/dispatches', { orderId, driverId: c.driverId, vehicleId: c.vehicleId ?? undefined, via: 'simulation' });
  },
};
