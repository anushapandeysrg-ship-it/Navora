import apiClient from './api';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
}

export type Params = Record<string, string | number | undefined>;
export type Payload = Record<string, unknown>;

export function resourceApi<T>(name: 'drivers' | 'vehicles' | 'orders') {
  return {
    async list(params: Params) {
      const res = await apiClient.get(`/${name}`, { params });
      return res.data.data as Page<T>;
    },
    async save(data: Payload, id?: string) {
      await (id ? apiClient.patch(`/${name}/${id}`, data) : apiClient.post(`/${name}`, data));
    },
    async setStatus(id: string, status: string) {
      await apiClient.patch(`/${name}/${id}/status`, { status });
    },
    async remove(id: string) {
      await apiClient.delete(`/${name}/${id}`);
    },
  };
}

export const recordApi = {
  async get<T>(path: string) {
    return (await apiClient.get(path)).data.data as T;
  },
  async post(path: string, data: Payload = {}) {
    await apiClient.post(path, data);
  },
};
