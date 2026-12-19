// DEMO DATA. No dashboard endpoints exist yet (Phase 3); replace these bodies
// with apiClient calls when they do.
import type { OrderStatus } from '../types';

export interface DashboardData {
  kpis: {
    activeVehicles: number;
    totalVehicles: number;
    pendingOrders: number;
    inProgress: number;
    completedToday: number;
    delayed: number;
  };
  volume: { day: string; delivered: number; failed: number }[];
  onTime: { hour: string; rate: number }[];
  recentOrders: { id: string; customer: string; status: OrderStatus; driver: string; eta: string; urgent?: boolean }[];
}

const demo: DashboardData = {
  kpis: { activeVehicles: 4, totalVehicles: 5, pendingOrders: 2, inProgress: 2, completedToday: 2, delayed: 1 },
  volume: [
    { day: 'Mon', delivered: 18, failed: 1 },
    { day: 'Tue', delivered: 24, failed: 2 },
    { day: 'Wed', delivered: 21, failed: 0 },
    { day: 'Thu', delivered: 29, failed: 3 },
    { day: 'Fri', delivered: 32, failed: 1 },
    { day: 'Sat', delivered: 15, failed: 0 },
    { day: 'Sun', delivered: 8, failed: 0 },
  ],
  onTime: [100, 95, 92, 88, 94, 97, 91, 86].map((rate, i) => ({ hour: `${String(8 + i).padStart(2, '0')}:00`, rate })),
  recentOrders: [
    { id: 'ORD-2024-001', customer: 'TechCorp Inc.', status: 'IN_TRANSIT', driver: 'Carlos M.', eta: '15 min' },
    { id: 'ORD-2024-002', customer: 'Fresh Foods Co.', status: 'PENDING', driver: '—', eta: '—' },
    { id: 'ORD-2024-003', customer: 'MedSupply Plus', status: 'PENDING', driver: '—', eta: '—', urgent: true },
    { id: 'ORD-2024-004', customer: 'Sunrise Bakery', status: 'DELIVERED', driver: 'Marcus J.', eta: 'Done' },
    { id: 'ORD-2024-005', customer: 'Luxe Retail Ltd.', status: 'ASSIGNED', driver: 'Priya S.', eta: '45 min' },
  ],
};

export const dashboardApi = {
  async get(): Promise<DashboardData> {
    return demo;
  },
};
