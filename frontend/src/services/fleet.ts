import apiClient from './api';
import type { OrderStatus } from '../types';

/** [longitude, latitude], as in GeoJSON */
export type Point = [number, number];

export interface FleetVehicle {
  id: string;
  plateNumber: string;
  status: string;
  driver: string | null;
  position: Point | null;
  trip: {
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    path: Point[];
    straight: boolean;
    distanceKm: number;
    durationMin: number;
    etaMin: number;
    late: boolean;
    pickup: Point;
    dropoff: Point;
  } | null;
}

export interface Candidate {
  driverId: string;
  name: string;
  plateNumber: string;
  distanceKm: number | null;
  onTimeRate: number;
  capacityKg: number;
  score: number;
}

export interface DispatchRecord {
  id: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  assignedAt: string;
  order: { orderNumber: string; customerName: string };
  driver: { firstName: string; lastName: string };
  route: { distanceKm: number; durationMin: number } | null;
}

export const fleetApi = {
  async fleet() {
    return (await apiClient.get('/dispatches/fleet')).data.data as FleetVehicle[];
  },
  async history() {
    return (await apiClient.get('/dispatches')).data.data as DispatchRecord[];
  },
  async candidates(orderId: string) {
    return (await apiClient.get('/dispatches/candidates', { params: { orderId } })).data.data as Candidate[];
  },
  async assign(orderId: string, driverId: string) {
    await apiClient.post('/dispatches', { orderId, driverId });
  },
};
