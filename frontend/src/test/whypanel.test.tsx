import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WhyPanel } from '../components/dispatch/WhyPanel';
import { explainApi, type Explanation, type ExplainedCandidate } from '../services/explain';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const factors = (a: number, b: number) => [
  { key: 'distance' as const, label: 'Distance to pickup', weight: 45, points: a, detail: '2 km from pickup' },
  { key: 'record' as const, label: 'On-time record', weight: 25, points: b, detail: '90% on time' },
  { key: 'capacity' as const, label: 'Vehicle fit', weight: 10, points: 8, detail: '20 kg in 100 kg' },
  { key: 'deadline' as const, label: 'Deadline', weight: 20, points: 20, detail: 'Expected to meet the deadline' },
  { key: 'fairness' as const, label: 'Workload balance', weight: 0, points: 0, detail: '' },
];
const cand = (rank: number, name: string, a: number, b: number): ExplainedCandidate => ({
  rank, driverId: `d${rank}`, name, vehicleId: `v${rank}`, plateNumber: `KA-${rank}`, score: a + b + 28, behindBest: 0, rejected: false,
  eligibility: { passed: true, checks: [{ key: 'capacity', label: 'Vehicle can carry the load', passed: true, detail: '20 kg load, 100 kg capacity' }] },
  factors: factors(a, b), strengths: [], concerns: [], summary: `Ranked #${rank}: ${name}.`,
});
const data: Explanation = {
  order: { id: 'o1', orderNumber: 'ORD-1', priority: 'NORMAL', weightKg: 20, deadline: null },
  weights: { configured: { distance: 45, record: 25, capacity: 10, deadline: 20, fairness: 0 }, effective: { distance: 45, record: 25, capacity: 10, deadline: 20, fairness: 0 }, priorityShift: false, usingDefaults: true },
  candidates: [cand(1, 'Priya Nair', 40, 20), cand(2, 'Ravi Kumar', 30, 24)],
  excluded: [{ driverId: 'd9', name: 'Suresh Kumar', reason: 'Driver is off duty, not available', failed: ['Driver is off duty, not available'], checks: [] }],
  rule: 'Hard eligibility is checked first.', generatedAt: '',
};

describe('WhyPanel', () => {
  it('explains the ranking, compares candidates and lists excluded drivers', async () => {
    const explain = vi.spyOn(explainApi, 'explain').mockResolvedValue(data);
    render(<QueryClientProvider client={new QueryClient()}><WhyPanel orderId="o1" /></QueryClientProvider>);
    expect(explain).not.toHaveBeenCalled(); // only loads when opened

    await userEvent.click(screen.getByRole('button', { name: /Why this recommendation/ }));
    expect(await screen.findByText(/Hard eligibility is checked first/)).toBeTruthy();
    expect(screen.getByText('Score: 88 / 100')).toBeTruthy();
    expect(screen.getByText('Eligibility (checked first)')).toBeTruthy();
    expect(screen.getByText(/Suresh Kumar/)).toBeTruthy();
    expect(screen.getByText(/off duty, not available/)).toBeTruthy();

    await userEvent.click(screen.getByLabelText('Compare Priya Nair'));
    await userEvent.click(screen.getByLabelText('Compare Ravi Kumar'));
    expect(screen.getByRole('region', { name: 'Comparison' })).toBeTruthy();

    await userEvent.click(screen.getByRole('tab', { name: /Ravi Kumar/ }));
    expect(screen.getByText('Score: 82 / 100')).toBeTruthy();
  });
});
