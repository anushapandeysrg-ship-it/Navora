import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CalendarPage } from '../pages/CalendarPage';
import { calendarApi, visibleDays } from '../services/calendar';
import apiClient from '../services/api';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ADMIN' } }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('calendar', () => {
  it('builds Monday-first weeks and six-week months', () => {
    const month = visibleDays('month', new Date(2026, 11, 20));
    expect(month).toHaveLength(42);
    expect(month[0]!.getDay()).toBe(1);
    expect(visibleDays('week', new Date(2026, 11, 20))[0]!.getDate()).toBe(14);
  });

  it('creates an event', async () => {
    vi.spyOn(calendarApi, 'list').mockResolvedValue([]);
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: { items: [], total: 0, page: 1, totalPages: 1 } } });
    const save = vi.spyOn(calendarApi, 'save').mockResolvedValue();
    render(<QueryClientProvider client={new QueryClient()}><CalendarPage /></QueryClientProvider>);

    await userEvent.click(screen.getByRole('button', { name: /Add event/ }));
    await userEvent.type(screen.getByLabelText('Title'), 'Team meeting');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ title: 'Team meeting', category: 'GENERAL' }), undefined);
  });
});
