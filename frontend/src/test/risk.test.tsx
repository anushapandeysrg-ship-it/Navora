import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RiskPage } from '../pages/RiskPage';
import { riskApi, type OrderRisk } from '../services/risk';

vi.mock('../hooks/useRole', () => ({ useRole: () => ({ canOperate: true, canManage: true }) }));
vi.mock('recharts', async (orig) => {
  const real = await orig<typeof import('recharts')>();
  return { ...real, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const risk: OrderRisk = {
  orderId: 'o1', orderNumber: 'ORD-1', customerName: 'Asha Stores', status: 'PENDING', priority: 'HIGH', deadline: null,
  driver: 'Priya Nair', plateNumber: 'KA-1', score: 84, level: 'CRITICAL', slackMin: -12, projectedArrivalAt: '2026-01-01T10:00:00Z',
  reasons: ['Expected 12 min after the deadline'], actions: ['Warn the customer and agree a new delivery time'],
  breakdown: [{ key: 'deadline', label: 'Deadline pressure', points: 33, max: 35, detail: 'Expected 12 min after the deadline' }],
};

describe('RiskPage', () => {
  it('shows levels, lists risks and explains one', async () => {
    vi.spyOn(riskApi, 'summary').mockResolvedValue({
      total: 1, counts: { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 1 }, averageScore: 84, top: [risk], trend: [],
    });
    const orders = vi.spyOn(riskApi, 'orders').mockResolvedValue([risk]);
    vi.spyOn(riskApi, 'detail').mockResolvedValue({ current: risk, closed: false, history: [] });
    render(<QueryClientProvider client={new QueryClient()}><RiskPage /></QueryClientProvider>);

    expect(await screen.findByText('ORD-1')).toBeTruthy();
    expect(screen.getAllByText(/Critical/).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByText('ORD-1'));
    expect(await screen.findByText('Why this score')).toBeTruthy();
    expect(screen.getByText('Suggested actions')).toBeTruthy();
    expect(screen.getByText(/Warn the customer/)).toBeTruthy();
    expect(screen.getByText(/Rules-based estimate/)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await userEvent.selectOptions(screen.getByLabelText('Level'), 'HIGH');
    expect(orders).toHaveBeenLastCalledWith({ level: 'HIGH', status: undefined, search: undefined });
  });
});
