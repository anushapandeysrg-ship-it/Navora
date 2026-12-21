import apiClient from './api';
import type { OrderStatus } from '../types';

/** [longitude, latitude], as in GeoJSON */
export type Point = [number, number];

export interface FleetVehicle {
  id: string;
  plateNumber: string;
  status: string;
  lastLocationAt: string | null;
  driver: string | null;
  position: Point | null;
  trip: {
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    path: Point[];
    travelled: Point[];
    straight: boolean;
    distanceKm: number;
    durationMin: number;
    etaMin: number;
    batchOrders: number | null;
    progress: number;
    late: boolean;
    pickup: Point;
    dropoff: Point;
  } | null;
}

export interface Candidate {
  driverId: string;
  vehicleId: string;
  name: string;
  plateNumber: string;
  distanceKm: number | null;
  onTimeRate: number;
  capacityKg: number;
  score: number;
  etaToPickupMin: number | null;
  meetsDeadline: boolean | null;
  reasons: string[];
}

export interface DispatchOptions {
  candidates: Candidate[];
  rejectedCount: number;
  reassigning: boolean;
  drivers: { id: string; name: string; vehicleId: string | null }[];
  vehicles: { id: string; plateNumber: string; capacityKg: number }[];
}

export interface RouteOption {
  coordinates: Point[];
  distanceKm: number;
  durationMin: number;
  straight: boolean;
}

export interface AssignmentEntry {
  id: string;
  action: string;
  driver: string;
  plate: string;
  by: string;
  createdAt: string;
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
  async simulation() {
    return (await apiClient.get('/dispatches/simulation')).data.data as { running: boolean };
  },
  async setSimulation(running: boolean) {
    await apiClient.post('/dispatches/simulation', { running });
  },
  async fleet() {
    return (await apiClient.get('/dispatches/fleet')).data.data as FleetVehicle[];
  },
  async history() {
    return (await apiClient.get('/dispatches')).data.data as DispatchRecord[];
  },
  async options(orderId: string) {
    return (await apiClient.get('/dispatches/options', { params: { orderId } })).data.data as DispatchOptions;
  },
  async routeOptions(orderId: string) {
    return (await apiClient.get('/dispatches/route-options', { params: { orderId } })).data.data as RouteOption[];
  },
  async assignments(orderId: string) {
    return (await apiClient.get('/dispatches/history', { params: { orderId } })).data.data as AssignmentEntry[];
  },
  async assign(input: { orderId: string; driverId: string; vehicleId?: string; routeOption?: number; overrideReason?: string }) {
    await apiClient.post('/dispatches', input);
  },
  async reject(orderId: string, driverId: string) {
    await apiClient.post('/dispatches/reject', { orderId, driverId });
  },
};
