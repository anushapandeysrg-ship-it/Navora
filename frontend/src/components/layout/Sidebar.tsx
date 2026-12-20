// =============================================================================
// components/layout/Sidebar.tsx — Persistent navigation sidebar
//
// Design: Wine-brown background, ivory text, blush-pink active indicator
// =============================================================================

import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Truck, Package, Zap, Users, Car,
  Route, BarChart3, Bot, Settings, X, Navigation, CalendarDays, Bell
} from 'lucide-react';
import { clsx } from 'clsx';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const navItems = [
  { label: 'Overview',   icon: LayoutDashboard, to: '/dashboard' },
  { label: 'Calendar',   icon: CalendarDays,     to: '/calendar' },
  { label: 'Notifications', icon: Bell,          to: '/notifications' },
  { label: 'Live Fleet', icon: Truck,            to: '/fleet' },
  { label: 'Orders',     icon: Package,          to: '/orders' },
  { label: 'Dispatch',   icon: Zap,              to: '/dispatch' },
  { label: 'Drivers',    icon: Users,            to: '/drivers' },
  { label: 'Vehicles',   icon: Car,              to: '/vehicles' },
  { label: 'Routes',     icon: Route,            to: '/routes' },
  { label: 'Analytics',  icon: BarChart3,        to: '/analytics' },
  { label: 'AI Copilot', icon: Bot,              to: '/copilot' },
  { label: 'Settings',   icon: Settings,         to: '/settings' },
];

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const location = useLocation();

  return (
    <aside
      className={clsx(
        // Base: fixed on mobile, static on desktop
        'flex flex-col w-64 min-h-screen bg-wine z-30 transition-transform duration-300',
        'fixed lg:static lg:translate-x-0',
        // invisible keeps the closed mobile drawer out of the tab order
        isOpen ? 'translate-x-0' : '-translate-x-full invisible lg:visible'
      )}
    >
      {/* Logo */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-rose flex items-center justify-center">
            <Navigation className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-heading font-bold text-white text-lg tracking-tight">
              NAVORA
            </span>
            <p className="text-[10px] text-blush/70 leading-none mt-0.5">Fleet Operations</p>
          </div>
        </div>
        {/* Close button (mobile only) */}
        <button
          onClick={onClose}
          className="lg:hidden text-white/60 hover:text-white p-1 rounded"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <p className="px-3 py-2 text-xs font-semibold text-white/30 uppercase tracking-widest">
          Operations
        </p>
        {navItems.slice(0, 9).map((item) => (
          <NavItem key={item.to} item={item} currentPath={location.pathname} onClose={onClose} />
        ))}

        <p className="px-3 py-2 mt-4 text-xs font-semibold text-white/30 uppercase tracking-widest">
          Intelligence
        </p>
        {navItems.slice(9, 11).map((item) => (
          <NavItem key={item.to} item={item} currentPath={location.pathname} onClose={onClose} />
        ))}

        <p className="px-3 py-2 mt-4 text-xs font-semibold text-white/30 uppercase tracking-widest">
          System
        </p>
        {navItems.slice(11).map((item) => (
          <NavItem key={item.to} item={item} currentPath={location.pathname} onClose={onClose} />
        ))}
      </nav>

      {/* Bottom: version info */}
      <div className="px-6 py-4 border-t border-white/10">
        <p className="text-[11px] text-white/30">NAVORA v1.0.0 · Phase 5</p>
      </div>
    </aside>
  );
}

// Individual nav item
function NavItem({
  item,
  currentPath,
  onClose,
}: {
  item: (typeof navItems)[0];
  currentPath: string;
  onClose: () => void;
}) {
  const isActive = currentPath === item.to || currentPath.startsWith(item.to + '/');
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      onClick={onClose}
      className={clsx(
        'nav-item w-full',
        isActive ? 'nav-item-active' : 'nav-item-inactive'
      )}
    >
      {/* Active indicator */}
      {isActive && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-blush rounded-r-full" />
      )}
      <Icon className={clsx('w-4.5 h-4.5 flex-shrink-0', isActive ? 'text-blush' : 'text-white/60')} />
      <span className={clsx('text-sm', isActive ? 'text-white font-semibold' : 'font-medium')}>
        {item.label}
      </span>
    </NavLink>
  );
}
