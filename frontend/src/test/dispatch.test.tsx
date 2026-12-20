import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DispatchPanel } from '../components/dispatch/DispatchPanel';
import { fleetApi } from '../services/fleet';

vi.mock('../components/map/RoutePreview', () => ({ RoutePreview: () => null }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DispatchPanel', () => {
  it('rejects, or assigns with a manually chosen vehicle', async () => {
    vi.spyOn(fleetApi, 'options').mockResolvedValue({
      rejectedCount: 0,
      reassigning: false,
      candidates: [{
        driverId: 'd1', vehicleId: 'v1', name: 'Priya Nair', plateNumber: 'KA-1', distanceKm: 2, etaToPickupMin: 7,
        onTimeRate: 95, capacityKg: 100, score: 88, meetsDeadline: true, reasons: ['2.0 km from pickup'],
      }],
      drivers: [{ id: 'd1', name: 'Priya Nair', vehicleId: 'v1' }],
      vehicles: [{ id: 'v2', plateNumber: 'KA-2', capacityKg: 500 }],
    });
    vi.spyOn(fleetApi, 'routeOptions').mockResolvedValue([{ coordinates: [], distanceKm: 3, durationMin: 9, straight: false }]);
    vi.spyOn(fleetApi, 'assignments').mockResolvedValue([]);
    const reject = vi.spyOn(fleetApi, 'reject').mockResolvedValue();
    const assign = vi.spyOn(fleetApi, 'assign').mockResolvedValue();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DispatchPanel orderId="o1" onDone={() => {}} />
      </QueryClientProvider>
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    expect(reject).toHaveBeenCalledWith('o1', 'd1');

    await userEvent.selectOptions(screen.getByLabelText('Driver'), 'd1');
    await userEvent.selectOptions(screen.getByLabelText('Vehicle'), 'v2');
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));
    expect(assign).toHaveBeenCalledWith({ orderId: 'o1', routeOption: 0, driverId: 'd1', vehicleId: 'v2' });
  });
});
