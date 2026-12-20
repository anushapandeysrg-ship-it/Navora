import apiClient from './api';
import type { OrderPriority, OrderStatus } from '../types';

export interface DashboardData {
  kpis: {
    activeVehicles: number;
    totalVehicles: number;
    pendingOrders: number;
    inProgress: number;
    completedToday: number;
    delayed: number;
  };
  onTimeRate: number | null;
  volume: { date: string; delivered: number; failed: number }[];
  byStatus: { name: OrderStatus; count: number }[];
  byPriority: { name: OrderPriority; count: number }[];
  recentOrders: { id: string; orderNumber: string; customerName: string; status: OrderStatus }[];
  topDrivers: {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    totalDeliveries: number;
    onTimeDeliveries: number;
  }[];
}

export const dashboardApi = {
  async get() {
    const res = await apiClient.get('/dashboard', { params: { tz: new Date().getTimezoneOffset() } });
    return res.data.data as DashboardData;
  },
};
