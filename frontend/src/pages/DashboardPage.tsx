// Operations overview. Every figure comes from the API.
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, Clock, Package, Truck } from 'lucide-react';
import { useDashboard } from '../hooks/useDashboard';
import { NotificationList } from '../components/notifications/NotificationList';
import { CountChart } from '../components/ui/CountChart';
import { DonutChart } from '../components/ui/DonutChart';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { addDays, calendarApi } from '../services/calendar';
import { fleetApi } from '../services/fleet';
import { dateTime, shortDay } from '../services/format';
import { resourceApi } from '../services/resources';
import { colors } from '../styles/tokens';

const localDate = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export function DashboardPage() {
  const { data, isPending, isError, refetch } = useDashboard();
  const today = addDays(new Date(), 0);
  const fleet = useQuery({ queryKey: ['fleet', 'overview'], queryFn: fleetApi.fleet, refetchInterval: 30_000 });
  const upcoming = useQuery({
    queryKey: ['calendar', 'upcoming', today.toDateString()],
    queryFn: () => calendarApi.list(today, addDays(today, 14)),
  });
  const orders = useQuery({
    queryKey: ['orders', 'volume'],
    queryFn: () => resourceApi<{ id: string; status: string; createdAt: string }>('orders').list({ sort: 'newest', limit: 100 }),
  });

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

  const vehicles = fleet.data ?? [];
  const onTrip = vehicles.filter((v) => v.trip);
  const inShop = vehicles.filter((v) => !v.trip && v.status === 'IN_MAINTENANCE').length;
  const created = Array.from({ length: 7 }, (_, i) => {
    const date = localDate(addDays(today, i - 6));
    return { day: shortDay(date), orders: (orders.data?.items ?? []).filter((o) => localDate(new Date(o.createdAt)) === date).length };
  });
  // Delivered and failed orders stay on the calendar, but are not upcoming
  const finished = new Set((orders.data?.items ?? []).filter((o) => o.status === 'DELIVERED' || o.status === 'FAILED').map((o) => o.id));
  const deliveries = (upcoming.data ?? [])
    .filter((e) => e.category === 'DELIVERY' && Date.parse(e.startAt) >= Date.now() && !finished.has(e.source?.id ?? ''))
    .slice(0, 5);

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Kpi label="Active vehicles" value={`${kpis.activeVehicles}/${kpis.totalVehicles}`} icon={Truck} to="/vehicles" />
        <Kpi label="Pending orders" value={kpis.pendingOrders} icon={Package} to="/dispatch" accent="rose" />
        <Kpi label="Deliveries in progress" value={kpis.inProgress} icon={Clock} to="/fleet" accent="dark" />
        <Kpi label="Completed today" value={kpis.completedToday} icon={CheckCircle2} to="/orders" />
        <Kpi label="Overdue deliveries" value={kpis.delayed} icon={AlertTriangle} to="/notifications" accent={kpis.delayed ? 'warn' : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Delivery performance, last 7 days" className="xl:col-span-2">
          <CountChart
            data={volume.map((v) => ({ ...v, day: shortDay(v.date) }))}
            x="day"
            bars={[
              { key: 'delivered', name: 'Delivered', color: colors.cherry },
              { key: 'failed', name: 'Failed', color: colors.iron },
            ]}
          />
        </Panel>
        <Panel title="On-time deliveries">
          {onTimeRate === null ? (
            <EmptyState title="No timed deliveries yet" />
          ) : (
            <DonutChart
              center={`${onTimeRate}%`}
              caption="on time, overall"
              data={[
                { name: 'On time %', value: onTimeRate, color: colors.cherry },
                { name: 'Late %', value: 100 - onTimeRate, color: colors.gold },
              ]}
            />
          )}
        </Panel>
        <Panel title="Orders received, last 7 days" className="xl:col-span-2">
          {orders.isPending ? <Skeleton className="h-56" /> : <CountChart data={created} x="day" bars={[{ key: 'orders', name: 'Orders', color: colors.iron }]} />}
        </Panel>
        <Panel title="Fleet utilization">
          {fleet.isPending ? (
            <Skeleton className="h-40" />
          ) : vehicles.length === 0 ? (
            <EmptyState title="No vehicles yet" />
          ) : (
            <DonutChart
              center={`${Math.round((onTrip.length / vehicles.length) * 100)}%`}
              caption="on a delivery now"
              data={[
                { name: 'On delivery', value: onTrip.length, color: colors.cherry },
                { name: 'Idle', value: vehicles.length - onTrip.length - inShop, color: colors.iron },
                { name: 'Maintenance', value: inShop, color: colors.gold },
              ]}
            />
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Fleet activity" link={{ to: '/fleet', label: 'Live map' }} flush>
          {onTrip.length === 0 ? (
            <EmptyState title="No vehicles on the road" />
          ) : (
            <ul className="divide-y divide-navora-border">
              {onTrip.map((v) => (
                <li key={v.id} className="px-5 py-3 text-sm">
                  <p className="flex justify-between gap-2">
                    <span className="font-mono text-xs font-medium">{v.plateNumber}</span>
                    <span className={clsx('text-xs', v.trip!.late ? 'rounded bg-gold px-1.5 font-semibold text-noir' : 'text-navora-muted')}>
                      {v.trip!.late ? 'Running late' : `${v.trip!.etaMin} min left`}
                    </span>
                  </p>
                  <p className="text-xs text-navora-muted truncate">{v.driver} · {v.trip!.customerName}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Upcoming deliveries" link={{ to: '/calendar', label: 'Calendar' }} flush>
          {deliveries.length === 0 ? (
            <EmptyState title="Nothing scheduled" />
          ) : (
            <ul className="divide-y divide-navora-border">
              {deliveries.map((e) => (
                <li key={e.id} className="px-5 py-3 border-l-4 !border-l-gold">
                  <p className="text-sm font-medium truncate">{e.title}</p>
                  <p className="text-xs text-navora-muted">{dateTime(e.startAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Operational alerts" link={{ to: '/notifications', label: 'View all' }} flush>
          <div className="max-h-80 overflow-y-auto">
            <NotificationList />
          </div>
        </Panel>
      </div>

      <Panel title="Recent orders" link={{ to: '/orders', label: 'View all' }} flush>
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
      </Panel>
    </div>
  );
}

const accents = {
  plain: { card: 'bg-bg-surface border-navora-border', label: 'text-iron', value: 'text-noir', icon: 'bg-eggshell text-noir' },
  dark: { card: 'bg-noir border-noir', label: 'text-eggshell', value: 'text-white', icon: 'bg-iron text-gold' },
  rose: { card: 'bg-bg-surface border-navora-border border-t-4 border-t-cherry', label: 'text-iron', value: 'text-cherry', icon: 'bg-cherry text-white' },
  warn: { card: 'bg-gold border-gold', label: 'text-noir', value: 'text-noir', icon: 'bg-noir text-gold' },
};

function Kpi({ label, value, icon: Icon, to, accent = 'plain' }: {
  label: string;
  value: number | string;
  icon: typeof Truck;
  to: string;
  accent?: keyof typeof accents;
}) {
  const a = accents[accent];
  return (
    <Link to={to} className={clsx('block rounded-lg border shadow-sm p-4 transition-all hover:-translate-y-0.5 hover:shadow-md', a.card)}>
      <span className={clsx('w-9 h-9 rounded-md flex items-center justify-center', a.icon)}>
        <Icon className="w-5 h-5" aria-hidden="true" />
      </span>
      <p className={clsx('font-heading text-2xl font-bold mt-3', a.value)}>{value}</p>
      <p className={clsx('text-xs font-semibold mt-0.5', a.label)}>{label}</p>
    </Link>
  );
}

function Panel({ title, link, flush, className, children }: {
  title: string;
  link?: { to: string; label: string };
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={clsx('navora-card overflow-hidden', className)}>
      <div className={clsx('flex items-center justify-between px-5 py-4', flush && 'border-b border-navora-border')}>
        <h2 className="font-heading font-semibold text-sm text-noir">{title}</h2>
        {link && <Link to={link.to} className="text-xs font-semibold text-cherry hover:underline">{link.label} →</Link>}
      </div>
      <div className={clsx(!flush && 'px-5 pb-5')}>{children}</div>
    </section>
  );
}
