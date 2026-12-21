import apiClient from './api';

export interface Check {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface Factor {
  key: 'distance' | 'record' | 'capacity' | 'deadline' | 'fairness';
  label: string;
  weight: number;
  points: number;
  detail: string;
}

export interface ExplainedCandidate {
  rank: number;
  driverId: string;
  name: string;
  vehicleId: string;
  plateNumber: string;
  score: number;
  behindBest: number;
  rejected: boolean;
  eligibility: { passed: boolean; checks: Check[] };
  factors: Factor[];
  strengths: string[];
  concerns: string[];
  summary: string;
}

export interface Weights {
  distance: number;
  record: number;
  capacity: number;
  deadline: number;
  fairness: number;
}

export interface Explanation {
  order: { id: string; orderNumber: string; priority: string; weightKg: number | null; deadline: string | null };
  weights: { configured: Weights; effective: Weights; priorityShift: boolean; usingDefaults: boolean };
  candidates: ExplainedCandidate[];
  excluded: { driverId: string; name: string; reason: string; failed: string[]; checks: Check[] }[];
  rule: string;
  generatedAt: string;
}

export interface Fairness {
  days: number;
  totalAssignments: number;
  perDriver: { driverId: string; name: string; assignments: number; sharePct: number; expectedPct: number; deviationPct: number }[];
  decisions: {
    total: number;
    followedTop: number;
    overridden: number;
    followedPct: number | null;
    withReason: number;
    recentOverrides: { orderNumber: string | null; chosen: string | null; reason: string | null; at: string }[];
  };
  fairnessWeight: number;
  note: string;
}

export const explainApi = {
  async explain(orderId: string) {
    return (await apiClient.get('/dispatches/explain', { params: { orderId } })).data.data as Explanation;
  },
  async weights() {
    return (await apiClient.get('/dispatches/weights')).data.data as Weights;
  },
  async saveWeights(w: Weights) {
    return (await apiClient.put('/dispatches/weights', w)).data.data as Weights;
  },
  async resetWeights() {
    return (await apiClient.post('/dispatches/weights/reset')).data.data as Weights;
  },
  async fairness(days = 7) {
    return (await apiClient.get('/dispatches/fairness', { params: { days } })).data.data as Fairness;
  },
};
