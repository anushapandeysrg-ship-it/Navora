import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { TopBar } from '../components/layout/TopBar';
import { LoginPage } from '../pages/LoginPage';
import { notificationsApi } from '../services/notifications';
import { validateRegister } from '../services/validation';

const login = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login,
    logout: vi.fn(),
    user: { firstName: 'Ada', lastName: 'Lee', email: 'ada@example.com', role: 'ADMIN' },
  }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
  it('shows recovery UI and recovers on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let broken = true;
    function Page() {
      if (broken) throw new Error('boom');
      return <p>recovered</p>;
    }
    render(<ErrorBoundary><Page /></ErrorBoundary>);
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('recovered')).toBeInTheDocument();
  });
});

describe('TopBar notifications', () => {
  it('opens the panel, marks an item read and closes on Escape', async () => {
    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      unreadCount: 1,
      items: [{ id: 'n1', type: 'ALERT', category: 'DELAYED', relatedEntity: null, title: 'Order delayed', message: 'Traffic', isRead: false, createdAt: '2026-01-01T10:00:00Z' }],
    });
    const setRead = vi.spyOn(notificationsApi, 'setRead').mockResolvedValue();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><TopBar onMenuClick={() => {}} /></MemoryRouter>
      </QueryClientProvider>
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
    expect(setRead).toHaveBeenCalledWith('n1', true);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('form validation', () => {
  it('blocks an empty login and shows field errors', async () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('enforces the password rules on register', () => {
    const base = { firstName: 'A', lastName: 'B', email: 'a@b.co', organizationName: 'Org' };
    expect(validateRegister({ ...base, password: 'weak' }).password).toBeDefined();
    expect(validateRegister({ ...base, password: 'Password123' })).toEqual({});
  });
});
