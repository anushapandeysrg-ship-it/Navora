// =============================================================================
// components/layout/TopBar.tsx — Top navigation bar
// =============================================================================

import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Bell, ChevronDown, LogOut, User, Settings, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { clsx } from 'clsx';
import { useNotifications } from '../../hooks/useNotifications';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { NotificationList } from '../notifications/NotificationList';
import { NAV_GROUPS } from './navigation';

interface TopBarProps {
  onMenuClick: () => void;
}

const pageNames: Record<string, string> = {
  '/dashboard':  'Operations Overview',
  '/fleet':      'Live Fleet',
  '/orders':     'Orders',
  '/dispatch':   'Dispatch',
  '/simulator':  'What-if Simulator',
  '/risk':       'Delivery Risk',
  '/batching':   'Smart Batching',
  '/drivers':    'Drivers',
  '/vehicles':   'Vehicles',
  '/analytics':  'Analytics',
  '/copilot':    'AI Copilot',
  '/settings':   'Settings',
  '/maintenance': 'Maintenance',
  '/profile':    'Profile',
  '/calendar':   'Operations Calendar',
  '/notifications': 'Notifications',
};

export function TopBar({ onMenuClick }: TopBarProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState<'profile' | 'notifications' | null>(null);
  const profileOpen = openMenu === 'profile';
  const notificationsOpen = openMenu === 'notifications';
  const closeMenu = useCallback(() => setOpenMenu(null), []);
  useEscapeKey(openMenu !== null, closeMenu);
  const unread = useNotifications().data?.unreadCount ?? 0;

  const pageName = pageNames[location.pathname] ?? 'NAVORA';
  const group = NAV_GROUPS.find((g) => g.items.some((i) => i.to === location.pathname))?.title ?? 'Account';
  const initials = user ? `${user.firstName[0]}${user.lastName[0]}` : '??';

  return (
    <header className="flex items-center justify-between gap-3 h-16 px-4 sm:px-6 bg-bg-surface border-b border-navora-border flex-shrink-0">
      {/* Left: menu button (mobile) + page title */}
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-md text-ink hover:bg-bg-base transition-colors"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <p className="hidden sm:block text-[11px] text-navora-muted leading-none mb-1 truncate">
            {user?.organization?.name ?? 'NAVORA'} / {group}
          </p>
          <h1 className="font-heading font-bold text-noir text-lg leading-none truncate">{pageName}</h1>
        </div>
      </div>

      <form
        role="search"
        className="hidden md:block relative flex-1 max-w-sm ml-auto"
        onSubmit={(e) => {
          e.preventDefault();
          const term = String(new FormData(e.currentTarget).get('q') ?? '').trim();
          if (term) navigate(`/orders?search=${encodeURIComponent(term)}`);
          e.currentTarget.reset();
        }}
      >
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-navora-muted" aria-hidden="true" />
        <input name="q" type="search" aria-label="Search orders" placeholder="Search orders, customers, addresses" className="navora-input !pl-9 !bg-bg-base" />
      </form>

      {/* Right: notifications + profile */}
      <div className="flex items-center gap-3">
        {/* Notification bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(notificationsOpen ? null : 'notifications')}
            className="relative p-2 rounded-lg hover:bg-bg-base transition-colors text-navora-muted hover:text-ink"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            aria-expanded={notificationsOpen}
          >
            <Bell className="w-5 h-5" />
            {unread > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-cherry rounded-full" />}
          </button>
          {notificationsOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={closeMenu} />
              <div
                role="dialog"
                aria-label="Notifications"
                className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 max-h-[70vh] overflow-y-auto bg-bg-surface rounded-lg border border-navora-border shadow-md z-20 animate-fade-in"
              >
                <Link to="/notifications" onClick={closeMenu} className="block text-center text-xs text-cherry hover:underline py-2 border-b border-navora-border">
                  View all notifications
                </Link>
                <NotificationList />
              </div>
            </>
          )}
        </div>

        {/* Profile dropdown */}
        <div className="relative">
          <button
            type="button"
            aria-label="Account menu"
            aria-expanded={profileOpen}
            onClick={() => setOpenMenu(profileOpen ? null : 'profile')}
            className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-lg hover:bg-bg-base transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-noir flex items-center justify-center text-white text-xs font-semibold font-heading">
              {initials}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-sm font-medium text-ink leading-none">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-navora-muted mt-0.5">{user?.role?.replace(/_/g, ' ')}</p>
            </div>
            <ChevronDown className={clsx('w-4 h-4 text-navora-muted transition-transform', profileOpen && 'rotate-180')} />
          </button>

          {/* Dropdown menu */}
          {profileOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={closeMenu} />
              <div className="absolute right-0 top-full mt-2 w-52 bg-bg-surface rounded-lg border border-navora-border shadow-md z-20 py-1 animate-fade-in">
                <div className="px-4 py-3 border-b border-navora-border">
                  <p className="text-sm font-semibold text-ink">{user?.firstName} {user?.lastName}</p>
                  <p className="text-xs text-navora-muted truncate">{user?.email}</p>
                </div>
                <Link to="/profile" onClick={closeMenu} className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-ink hover:bg-bg-base transition-colors">
                  <User className="w-4 h-4 text-navora-muted" />
                  Profile
                </Link>
                <Link to="/settings" onClick={closeMenu} className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-ink hover:bg-bg-base transition-colors">
                  <Settings className="w-4 h-4 text-navora-muted" />
                  Settings
                </Link>
                <div className="border-t border-navora-border my-1" />
                <button
                  onClick={logout}
                  className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-status-error hover:bg-status-error/10 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
