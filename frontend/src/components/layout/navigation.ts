import {
  BarChart3, Bell, Bot, CalendarDays, Car, FlaskConical, Layers, ShieldAlert, LayoutDashboard, Package, Settings, Truck, Users, Wrench, Zap,
} from 'lucide-react';

// The sidebar and the breadcrumbs both read this
export const NAV_GROUPS = [
  {
    title: 'Operations',
    items: [
      { label: 'Overview', icon: LayoutDashboard, to: '/dashboard' },
      { label: 'Calendar', icon: CalendarDays, to: '/calendar' },
      { label: 'Live Fleet', icon: Truck, to: '/fleet' },
      { label: 'Orders', icon: Package, to: '/orders' },
      { label: 'Dispatch', icon: Zap, to: '/dispatch' },
      { label: 'Batching', icon: Layers, to: '/batching' },
      { label: 'What-if', icon: FlaskConical, to: '/simulator' },
    ],
  },
  {
    title: 'Resources',
    items: [
      { label: 'Drivers', icon: Users, to: '/drivers' },
      { label: 'Vehicles', icon: Car, to: '/vehicles' },
      { label: 'Maintenance', icon: Wrench, to: '/maintenance' },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { label: 'Analytics', icon: BarChart3, to: '/analytics' },
      { label: 'Delivery Risk', icon: ShieldAlert, to: '/risk' },
      { label: 'AI Copilot', icon: Bot, to: '/copilot' },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Notifications', icon: Bell, to: '/notifications' },
      { label: 'Settings', icon: Settings, to: '/settings' },
    ],
  },
];
