// Operations overview. Every figure comes from the database.
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Package, Truck } from 'lucide-react';
import { useDashboard } from '../hooks/useDashboard';
import { NotificationList } from '../components/notifications/NotificationList';
import { CountChart } from '../components/ui/CountChart';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { shortDay } from '../services/format';
import { colors } from '../styles/tokens';

export function DashboardPage() {
  const { data, isPending, isError, refetch } = useDashboard();

  if (isPending) {
    return (
      <div className="space-y-6" aria-label="Loading dashboard">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (isError) {
    return <ErrorState title="Could not load the dashboard" onRetry={() => void refetch()} />;
  }
  const { kpis, volume, recentOrders, onTimeRate } = data;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Kpi label="Vehicles in service" value={`${kpis.activeVehicles}/${kpis.totalVehicles}`} icon={<Truck className="w-5 h-5 text-terracotta" />} />
        <Kpi label="Pending orders" value={kpis.pendingOrders} icon={<Package className="w-5 h-5 text-blush" />} />
        <Kpi label="In progress" value={kpis.inProgress} icon={<Clock className="w-5 h-5 text-rose" />} />
        <Kpi label="Delivered today" value={kpis.completedToday} icon={<CheckCircle2 className="w-5 h-5 text-status-success" />} />
        <Kpi label="Overdue" value={kpis.delayed} icon={<AlertTriangle className="w-5 h-5 text-status-warning" />} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 navora-card p-5">
          <div className="flex justify-between mb-4">
            <h2 className="font-heading font-semibold text-base">Deliveries, last 7 days</h2>
            <p className="text-xs text-navora-muted">On time overall: {onTimeRate === null ? '—' : `${onTimeRate}%`}</p>
          </div>
          <CountChart
            data={volume.map((v) => ({ ...v, day: shortDay(v.date) }))}
            x="day"
            bars={[
              { key: 'delivered', name: 'Delivered', color: colors.roseRed },
              { key: 'failed', name: 'Failed', color: colors.wineBrown },
            ]}
          />
        </section>
        <section className="navora-card overflow-hidden">
          <h2 className="font-heading font-semibold text-base px-5 py-4 border-b border-navora-border">Alerts</h2>
          <div className="max-h-64 overflow-y-auto">
            <NotificationList />
          </div>
        </section>
      </div>

      <section className="navora-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-navora-border">
          <h2 className="font-heading font-semibold text-base">Recent orders</h2>
          <Link to="/orders" className="text-xs text-rose hover:underline">View all →</Link>
        </div>
        {recentOrders.length === 0 ? (
          <EmptyState title="No orders yet" />
        ) : (
          <ul className="divide-y divide-navora-border">
            {recentOrders.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className="font-mono text-xs font-medium">{o.orderNumber}</span>
                <span className="flex-1 truncate">{o.customerName}</span>
                <StatusBadge status={o.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, icon }: { label: string; value: number | string; icon: ReactNode }) {
  return (
    <div className="navora-card p-4">
      {icon}
      <p className="font-heading text-2xl font-bold mt-2">{value}</p>
      <p className="text-xs font-semibold text-navora-muted mt-1">{label}</p>
    </div>
  );
}
