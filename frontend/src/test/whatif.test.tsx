import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WhatIfPage } from '../pages/WhatIfPage';
import { simulationApi, type SimCandidate, type Simulation } from '../services/simulation';
import apiClient from '../services/api';

vi.mock('../hooks/useRole', () => ({ useRole: () => ({ canOperate: true, canManage: true }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const base: SimCandidate = {
  driverId: 'd1', driverName: 'Priya Nair', vehicleId: 'v1', plateNumber: 'KA-1', eligible: true, blockers: [], score: 88,
  breakdown: { distance: 40, record: 20, capacity: 10, deadline: 18 }, reasons: [], locationKnown: true,
  distanceToPickupKm: 2, etaToPickupMin: 7, deliveryDistanceKm: 5, deliveryDurationMin: 14, additionalDistanceKm: 2, totalDistanceKm: 7,
  estimatedDeliveryAt: new Date().toISOString(), deadlineSlackMin: 30, meetsDeadline: true, estimatedRoute: false,
  capacity: { vehicleKg: 100, loadKg: 20, fits: true }, workload: { activeDeliveries: 0, completedLast24h: 2 },
  impact: {
    otherPendingOrders: 1, affectedOrders: [{ orderNumber: 'ORD-9', customerName: 'Acme', change: 'no_option', before: { driver: 'Priya Nair', score: 80 }, after: null }],
    vehicleTakenFrom: null, activeDeliveriesAffected: 0,
    scenario: {
      before: { idleDrivers: 2, freeVehicles: 2, vehiclesOnDelivery: 0, totalVehicles: 2, waitingOrders: 2, waitingWithFeasibleDriver: 1, driverActiveDeliveries: 0 },
      after: { idleDrivers: 1, freeVehicles: 1, vehiclesOnDelivery: 1, totalVehicles: 2, waitingOrders: 1, waitingWithFeasibleDriver: 0, driverActiveDeliveries: 1 },
    },
  },
};

const list = <T,>(items: T[]) => ({ data: { data: { items, total: items.length, page: 1, totalPages: 1 } } });

describe('WhatIfPage', () => {
  it('compares candidates, explains blockers, and approves only after confirmation', async () => {
    const order = { id: 'o1', orderNumber: 'ORD-1', customerName: 'Asha', priority: 'NORMAL', weightKg: 20 };
    const drivers = [
      { id: 'd1', firstName: 'Priya', lastName: 'Nair', status: 'AVAILABLE' },
      { id: 'd2', firstName: 'Ravi', lastName: 'K', status: 'OFF_DUTY' },
    ];
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) =>
      (url === '/orders' ? list([order]) : url === '/drivers' ? list(drivers) : list([])) as never);
    const sim: Simulation = {
      simulatedAt: '', readOnly: true, bestIndex: 0, warnings: [], note: 'Simulation only. Nothing was changed.',
      order: { id: 'o1', orderNumber: 'ORD-1', customerName: 'Asha', priority: 'NORMAL', weightKg: 20, scheduledAt: null, directDistanceKm: 4 },
      candidates: [base, { ...base, driverId: 'd2', driverName: 'Ravi K', eligible: false, score: null, blockers: ['Driver is off duty'], impact: null }],
    };
    const simulate = vi.spyOn(simulationApi, 'simulate').mockResolvedValue(sim);
    const approve = vi.spyOn(simulationApi, 'approve').mockResolvedValue();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <WhatIfPage />
      </QueryClientProvider>
    );

    await userEvent.selectOptions(await screen.findByLabelText('Pending order'), 'o1');
    await userEvent.click(screen.getByLabelText(/Priya Nair/));
    await userEvent.click(screen.getByLabelText(/Ravi K/));
    await userEvent.click(screen.getByRole('button', { name: /Simulate 2 selected/ }));

    expect(simulate).toHaveBeenCalledWith('o1', [{ driverId: 'd1' }, { driverId: 'd2' }]);
    expect(await screen.findByText('Best option')).toBeTruthy();
    expect(screen.getByText('Not eligible')).toBeTruthy();
    expect(screen.getByText(/Driver is off duty/)).toBeTruthy();
    expect(screen.getByText(/Simulation only/)).toBeTruthy();
    expect(screen.getByText('No driver left')).toBeTruthy();
    expect(approve).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Approve this assignment' }));
    expect(approve).not.toHaveBeenCalled(); // needs the confirmation
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(approve).toHaveBeenCalledWith('o1', expect.objectContaining({ driverId: 'd1' }));
  });
});
