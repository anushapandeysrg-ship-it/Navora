import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { OrdersPage } from '../pages/OrdersPage';
import apiClient from '../services/api';

let role = 'ADMIN';
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role } }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  role = 'ADMIN';
});

const order = {
  id: 'o1', orderNumber: 'ORD-1', customerName: 'Acme', pickupAddress: 'Dock', deliveryAddress: 'Pier 1',
  status: 'PENDING', priority: 'URGENT',
};

function setup() {
  vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: { items: [order], total: 1, page: 1, totalPages: 1 } } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><OrdersPage /></MemoryRouter>
    </QueryClientProvider>
  );
}

describe('OrdersPage', () => {
  it('lists orders and sends a status change', async () => {
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({});
    setup();
    await userEvent.selectOptions(await screen.findByLabelText('Change status'), 'CANCELLED');
    expect(patch).toHaveBeenCalledWith('/orders/o1/status', { status: 'CANCELLED' });
  });

  it('keeps the dialog open and shows the server error', async () => {
    vi.spyOn(apiClient, 'patch').mockRejectedValue({ response: { data: { error: 'Order not found' } } });
    setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Order not found');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows details with status history', async () => {
    setup();
    await screen.findByText('ORD-1');
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { data: { ...order, dispatch: null, statusHistory: [{ id: 'h1', status: 'PENDING', changedBy: 'a@b.co', note: null, createdAt: '2026-01-01T00:00:00Z' }] } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByText(/a@b\.co/)).toBeInTheDocument();
  });

  it('hides editing controls from viewers', async () => {
    role = 'VIEWER';
    setup();
    await screen.findByText('ORD-1');
    expect(screen.queryByRole('button', { name: /Add order/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Change status')).not.toBeInTheDocument();
  });
});
