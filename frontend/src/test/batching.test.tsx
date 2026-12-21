import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BatchingPage } from '../pages/BatchingPage';
import { batchApi, type Batch } from '../services/batches';
import apiClient from '../services/api';

vi.mock('../components/map/BatchMap', () => ({ BatchMap: () => <div>map</div> }));
vi.mock('../hooks/useRole', () => ({ useRole: () => ({ canOperate: true, canManage: true }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const batch: Batch = {
  id: 'b1', status: 'PROPOSED', driverId: 'd1', vehicleId: 'v1', driver: 'Priya Nair', plateNumber: 'KA-1', loadKg: 60, capacityKg: 200,
  distanceKm: 12.4, durationMin: 34, separateKm: 30.1, separateMin: 80, routeEstimated: false,
  savings: { km: 17.7, min: 46, pct: 59 }, reasons: ['3 orders with pickups within 5 km and drop-offs within 4 km of each other'], warnings: [], engine: 'postgis', path: [[77.6, 12.97], [77.64, 12.97]],
  orders: [
    { id: 'o1', orderNumber: 'ORD-1', customerName: 'A', weightKg: 20, priority: 'NORMAL', scheduledAt: null, pickupAddress: 'MG Road', deliveryAddress: 'Indiranagar' },
    { id: 'o2', orderNumber: 'ORD-2', customerName: 'B', weightKg: 20, priority: 'NORMAL', scheduledAt: null, pickupAddress: 'MG Road', deliveryAddress: 'Indiranagar' },
    { id: 'o3', orderNumber: 'ORD-3', customerName: 'C', weightKg: 20, priority: 'NORMAL', scheduledAt: null, pickupAddress: 'MG Road', deliveryAddress: 'Indiranagar' },
  ],
  stops: [
    { id: 's1', orderId: 'o1', orderNumber: 'ORD-1', type: 'PICKUP', sequence: 1, latitude: 12.97, longitude: 77.6, etaMin: 3, deadlineAt: null, slackMin: null },
    { id: 's2', orderId: 'o1', orderNumber: 'ORD-1', type: 'DELIVERY', sequence: 2, latitude: 12.97, longitude: 77.64, etaMin: 14, deadlineAt: null, slackMin: 12 },
  ],
  decisionNote: null, createdAt: '2026-01-01T10:00:00Z',
};

describe('BatchingPage', () => {
  it('suggests batches, explains them and only dispatches after confirmation', async () => {
    vi.spyOn(batchApi, 'list').mockResolvedValue([batch]);
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: { items: [], total: 0, page: 1, totalPages: 1 } } } as never);
    const generate = vi.spyOn(batchApi, 'generate').mockResolvedValue({
      engine: 'postgis', params: { pickupKm: 5, dropoffKm: 4, maxOrders: 5, minSavingPct: 10 }, created: 1, batches: [batch],
      unbatched: [{ orderNumber: 'ORD-9', reason: 'No other pending order is close enough to share a trip' }],
    });
    const approve = vi.spyOn(batchApi, 'approve').mockResolvedValue({ ...batch, status: 'APPROVED' });
    render(<QueryClientProvider client={new QueryClient()}><BatchingPage /></QueryClientProvider>);

    expect(await screen.findByText('59% less')).toBeTruthy();
    expect(screen.getByText(/12.4 km instead of 30.1 km/)).toBeTruthy();
    expect(screen.getByText(/Why these orders together/)).toBeTruthy();
    expect(screen.getByText('Stops in order')).toBeTruthy();
    expect(screen.getByText('12 min to spare')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Suggest batches/ }));
    expect(generate).toHaveBeenCalledWith({ pickupKm: 5, dropoffKm: 4, maxOrders: 5, minSavingPct: 10 });
    expect(await screen.findByText(/PostGIS/)).toBeTruthy();
    expect(screen.getByText(/Why were some orders not batched/)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Approve and dispatch/ }));
    expect(approve).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(approve).toHaveBeenCalledWith('b1');
  });
});
