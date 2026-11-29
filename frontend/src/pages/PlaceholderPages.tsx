// =============================================================================
// Shared placeholder pages — these will become full pages in Phase 3+
// =============================================================================

import { Package, Zap, Users, Car, Route, BarChart3, Bot, Settings } from 'lucide-react';
import { ComingSoonBadge } from '../components/ui/ComingSoonBadge';

function PlaceholderPage({ title, description, icon: Icon, phase, features }: {
  title: string;
  description: string;
  icon: React.ElementType;
  phase: string;
  features: string[];
}) {
  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-heading text-xl font-bold text-espresso">{title}</h1>
          <p className="text-sm text-navora-muted mt-0.5">{description}</p>
        </div>
        <ComingSoonBadge phase={phase} label="Coming soon" />
      </div>

      <div className="navora-card p-10 flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-blush/10 flex items-center justify-center mb-5">
          <Icon className="w-8 h-8 text-blush" />
        </div>
        <h2 className="font-heading text-lg font-semibold text-espresso mb-2">{title}</h2>
        <p className="text-navora-muted text-sm max-w-sm mb-6">{description}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left w-full max-w-sm">
          {features.map((f) => (
            <div key={f} className="flex items-center gap-2 text-sm text-espresso bg-bg-base rounded-lg px-3 py-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blush flex-shrink-0" />
              {f}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function OrdersPage() {
  return <PlaceholderPage
    title="Orders" icon={Package} phase="Phase 3"
    description="Create, manage, and track delivery orders"
    features={['Order creation & editing', 'Status tracking', 'Priority management', 'Customer details', 'Search & filter', 'Bulk actions']}
  />;
}

export function DispatchPage() {
  return <PlaceholderPage
    title="Dispatch" icon={Zap} phase="Phase 4"
    description="Assign orders to drivers and vehicles intelligently"
    features={['AI-assisted matching', 'Manual assignment', 'Capacity constraints', 'Route optimization', 'Driver availability', 'Conflict detection']}
  />;
}

export function DriversPage() {
  return <PlaceholderPage
    title="Drivers" icon={Users} phase="Phase 3"
    description="Manage your driver roster and performance"
    features={['Driver profiles', 'Status tracking', 'Performance ratings', 'License management', 'Availability calendar', 'Delivery history']}
  />;
}

export function VehiclesPage() {
  return <PlaceholderPage
    title="Vehicles" icon={Car} phase="Phase 3"
    description="Fleet vehicle management and maintenance tracking"
    features={['Vehicle registry', 'Capacity details', 'Maintenance status', 'GPS history', 'Driver assignment', 'Mileage tracking']}
  />;
}

export function RoutesPage() {
  return <PlaceholderPage
    title="Routes" icon={Route} phase="Phase 4"
    description="Plan, visualize, and optimize delivery routes"
    features={['Route planning', 'OSRM integration', 'Turn-by-turn directions', 'Traffic awareness', 'Multi-stop routes', 'Route history']}
  />;
}

export function AnalyticsPage() {
  return <PlaceholderPage
    title="Analytics" icon={BarChart3} phase="Phase 3"
    description="Fleet performance insights and operational metrics"
    features={['Delivery KPIs', 'On-time rate trends', 'Driver performance', 'Fleet utilization', 'Revenue per route', 'Custom date ranges']}
  />;
}

export function AICopilotPage() {
  return <PlaceholderPage
    title="AI Copilot" icon={Bot} phase="Phase 5"
    description="Conversational AI for fleet operations decisions"
    features={['Natural language queries', 'Dispatch recommendations', 'Delay risk detection', 'Operational summaries', 'Action confirmation', 'Audit trail']}
  />;
}

export function SettingsPage() {
  return <PlaceholderPage
    title="Settings" icon={Settings} phase="Phase 6"
    description="Organization, users, and platform configuration"
    features={['Organization profile', 'User management', 'Role permissions', 'Notification preferences', 'API keys', 'Integrations']}
  />;
}
