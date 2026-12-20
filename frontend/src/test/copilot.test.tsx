import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AICopilotPage } from '../pages/AICopilotPage';
import { copilotApi } from '../services/copilot';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ADMIN' } }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AI Copilot', () => {
  it('does not assign anything until Confirm is clicked', async () => {
    vi.spyOn(copilotApi, 'chat').mockResolvedValue({
      text: 'Priya is closest.',
      proposals: [{ orderId: 'o1', orderNumber: 'ORD-1', customerName: 'Acme', driverId: 'd1', driverName: 'Priya Nair', reason: 'Nearest' }],
    });
    const confirm = vi.spyOn(copilotApi, 'confirm').mockResolvedValue();
    render(<QueryClientProvider client={new QueryClient()}><AICopilotPage /></QueryClientProvider>);

    await userEvent.type(screen.getByLabelText('Message'), 'Who takes ORD-1?');
    await userEvent.click(screen.getByRole('button', { name: /Send/ }));
    const button = await screen.findByRole('button', { name: 'Confirm' });
    expect(confirm).not.toHaveBeenCalled();

    await userEvent.click(button);
    expect(confirm).toHaveBeenCalledWith('o1', 'd1');
    expect(await screen.findByText(/Assigned\./)).toBeInTheDocument();
  });
});
