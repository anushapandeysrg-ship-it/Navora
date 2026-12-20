import apiClient from './api';
import type { NotificationList } from '../types';

export const notificationsApi = {
  async list(params?: { category?: string; unread?: 'true' }) {
    const res = await apiClient.get('/notifications', { params });
    return res.data.data as NotificationList;
  },
  async setRead(id: string, isRead: boolean) {
    await apiClient.patch(`/notifications/${id}`, { isRead });
  },
  async markAllRead() {
    await apiClient.post('/notifications/read-all');
  },
};
