import apiClient from './api';
import type { Point } from './fleet';

export interface BatchStop {
  id: string;
  orderId: string;
  orderNumber: string;
  type: 'PICKUP' | 'DELIVERY';
  sequence: number;
  latitude: number;
  longitude: number;
  etaMin: number;
  deadlineAt: string | null;
  slackMin: number | null;
}

export interface BatchOrderInfo {
  id: string;
  orderNumber: string;
  customerName: string;
  weightKg: number | null;
  priority: string;
  scheduledAt: string | null;
  pickupAddress: string;
  deliveryAddress: string;
}

export interface Batch {
  id: string;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  driverId: string | null;
  vehicleId: string | null;
  driver: string | null;
  plateNumber: string | null;
  loadKg: number;
  capacityKg: number | null;
  distanceKm: number;
  durationMin: number;
  separateKm: number;
  separateMin: number;
  routeEstimated: boolean;
  savings: { km: number; min: number; pct: number };
  reasons: string[];
  warnings: string[];
  engine: string;
  path: Point[];
  orders: BatchOrderInfo[];
  stops: BatchStop[];
  decisionNote: string | null;
  createdAt: string;
}

export interface BatchParams {
  pickupKm: number;
  dropoffKm: number;
  maxOrders: number;
  minSavingPct: number;
}

export interface GenerateResult {
  engine: string;
  params: BatchParams;
  created: number;
  batches: Batch[];
  unbatched: { orderNumber: string; reason: string }[];
}

export const batchApi = {
  async list(status?: string) {
    return (await apiClient.get('/batches', { params: { status } })).data.data as Batch[];
  },
  async generate(params: Partial<BatchParams>) {
    return (await apiClient.post('/batches/generate', params)).data.data as GenerateResult;
  },
  async edit(id: string, input: { driverId?: string; vehicleId?: string; removeOrderIds?: string[] }) {
    return (await apiClient.patch(`/batches/${id}`, input)).data.data as Batch;
  },
  async approve(id: string) {
    return (await apiClient.post(`/batches/${id}/approve`)).data.data as Batch;
  },
  async reject(id: string, note?: string) {
    return (await apiClient.post(`/batches/${id}/reject`, { note })).data.data as Batch;
  },
};
