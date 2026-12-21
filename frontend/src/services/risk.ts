import apiClient from './api';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface RiskFactor {
  key: string;
  label: string;
  points: number;
  max: number;
  detail: string;
}

export interface OrderRisk {
  orderId: string;
  orderNumber: string;
  customerName: string;
  status: string;
  priority: string;
  deadline: string | null;
  driver: string | null;
  plateNumber: string | null;
  score: number;
  level: RiskLevel;
  breakdown: RiskFactor[];
  reasons: string[];
  actions: string[];
  slackMin: number | null;
  projectedArrivalAt: string;
}

export interface RiskSummary {
  total: number;
  counts: Record<RiskLevel, number>;
  averageScore: number;
  top: OrderRisk[];
  trend: ({ date: string } & Record<RiskLevel, number>)[];
}

export interface RiskSettings {
  intervalMin: number;
  notifyLevel: RiskLevel;
  lastRunAt: string | null;
}

export interface RiskDetail {
  current: OrderRisk | null;
  closed: boolean;
  history: { score: number; level: RiskLevel; assessedAt: string }[];
}

export const riskApi = {
  async orders(params: { level?: string; status?: string; search?: string }) {
    return (await apiClient.get('/risk/orders', { params })).data.data as OrderRisk[];
  },
  async summary() {
    return (await apiClient.get('/risk/summary')).data.data as RiskSummary;
  },
  async detail(id: string) {
    return (await apiClient.get(`/risk/orders/${id}`)).data.data as RiskDetail;
  },
  async settings() {
    return (await apiClient.get('/risk/settings')).data.data as RiskSettings;
  },
  async saveSettings(input: Partial<Pick<RiskSettings, 'intervalMin' | 'notifyLevel'>>) {
    return (await apiClient.patch('/risk/settings', input)).data.data as RiskSettings;
  },
  async refresh() {
    return (await apiClient.post('/risk/refresh')).data.data as { assessed: number; stored: number; notified: number };
  },
};
