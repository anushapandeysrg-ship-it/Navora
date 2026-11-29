// =============================================================================
// services/api.ts — Axios API client + typed API methods
// =============================================================================

import axios, { AxiosInstance, AxiosError } from 'axios';

// Create Axios instance with base config
const apiClient: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor: attach JWT token from localStorage
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('navora_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: unwrap data, handle auth errors
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Token expired — clear local state and redirect
      localStorage.removeItem('navora_access_token');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;

// ---------------------------------------------------------------------------
// Typed API methods
// ---------------------------------------------------------------------------

interface LoginInput { email: string; password: string; }
interface RegisterInput {
  email: string; password: string;
  firstName: string; lastName: string;
  organizationName: string;
}

export const authApi = {
  async login(data: LoginInput) {
    const res = await apiClient.post('/auth/login', data);
    return res.data.data as { user: User; accessToken: string };
  },

  async register(data: RegisterInput) {
    const res = await apiClient.post('/auth/register', data);
    return res.data.data as { user: User; accessToken: string };
  },

  async me(token?: string) {
    const res = await apiClient.get('/auth/me', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    return res.data.data as User;
  },
};

export const healthApi = {
  async check() {
    const res = await apiClient.get('/health');
    return res.data.data as HealthStatus;
  },
};

// ---------------------------------------------------------------------------
// Shared types (also defined in types/index.ts — keep in sync)
// ---------------------------------------------------------------------------

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  organizationId: string;
  organization: { id: string; name: string; slug: string };
}

interface HealthStatus {
  status: 'healthy' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptime: number;
  timestamp: string;
  responseTimeMs: number;
  dependencies: {
    database: { status: string; latencyMs: number | null };
  };
}
