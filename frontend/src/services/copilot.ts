import apiClient from './api';

export interface Proposal {
  orderId: string;
  orderNumber: string;
  customerName: string;
  driverId: string;
  driverName: string;
  reason: string;
}

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export const copilotApi = {
  async chat(messages: ChatTurn[]) {
    // Model replies take longer than ordinary requests
    const res = await apiClient.post('/copilot/chat', { messages }, { timeout: 90_000 });
    return res.data.data as { text: string; proposals: Proposal[] };
  },
  async confirm(orderId: string, driverId: string) {
    await apiClient.post('/copilot/confirm', { orderId, driverId });
  },
};
