// =============================================================================
// pages/DashboardPage.tsx — Operations Overview Dashboard
//
// KPIs, fleet map preview, recent orders, alerts, analytics charts.
// KPIs, charts and orders are demo data (services/dashboard.ts); alerts are live.
// =============================================================================

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Truck, Package, Clock, CheckCircle2, AlertTriangle,
  TrendingUp, ArrowUpRight, ArrowDownRight, RefreshCw
} from 'lucide-react';
import { healthApi } from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { colors } from '../styles/tokens';
import { useDashboard } from '../hooks/useDashboard';
import { NotificationList } from '../components/notifications/NotificationList';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

export function DashboardPage() {
  // Backend health check — shows real connectivity status
  const { data: health, isLoading: healthLoading } = useQuery({
    queryKey: ['health'],
    queryFn: () => healthApi.check(),
    refetchInterval: 30_000,
  });

  const { data, isPending, isError, refetch } = useDashboard();

  if (isPending) {
    return (
      <div className="space-y-6" aria-label="Loading dashboard">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32" />)}
        </div>
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (isError) {
    return <ErrorState title="Could not load the dashboard" onRetry={() => void refetch()} />;
  }
  const { kpis, volume, onTime, recentOrders } = data;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Demo data notice */}
      <div className="flex items-center gap-2 bg-golden/10 border border-golden/30 rounded-lg px-4 py-2.5">
        <RefreshCw className="w-4 h-4 text-golden flex-shrink-0" />
        <p className="text-xs text-espresso">
          <span className="font-semibold">Demo data:</span> KPIs, charts and orders are built-in sample figures.
          Live data arrives in Phase 3. Alerts are live.
        </p>
        {!healthLoading && health && (
          <span className={`ml-auto text-xs font-medium px-2 py-0.5 rounded-full ${health.status === 'healthy' ? 'bg-green-100 text-status-success' : 'bg-red-100 text-status-error'}`}>
            API {health.status}
          </span>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Active Vehicles"
          value={`${kpis.activeVehicles}/${kpis.totalVehicles}`}
          icon={<Truck className="w-5 h-5 text-terracotta" />}
          iconBg="bg-terracotta/10"
          change={null}
          suffix="online"
        />
        <KpiCard
          label="Pending Orders"
          value={kpis.pendingOrders}
          icon={<Package className="w-5 h-5 text-blush" />}
          iconBg="bg-blush/10"
          change={null}
          suffix="needs dispatch"
        />
        <KpiCard
          label="In Progress"
          value={kpis.inProgress}
          icon={<Clock className="w-5 h-5 text-rose" />}
          iconBg="bg-rose/10"
          change={null}
          suffix="active routes"
        />
        <KpiCard
          label="Completed Today"
          value={kpis.completedToday}
          icon={<CheckCircle2 className="w-5 h-5 text-status-success" />}
          iconBg="bg-green-100"
          change={null}
          suffix="deliveries"
        />
        <KpiCard
          label="Delayed"
          value={kpis.delayed}
          icon={<AlertTriangle className="w-5 h-5 text-status-warning" />}
          iconBg="bg-yellow-100"
          change={null}
          suffix="needs attention"
          danger={kpis.delayed > 0}
        />
      </div>

      {/* Main grid: charts + orders */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Delivery Volume Chart */}
        <div className="xl:col-span-2 navora-card p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-heading font-semibold text-espresso text-base">Delivery Volume</h2>
              <p className="text-xs text-navora-muted mt-0.5">Last 7 days</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-rose inline-block" /> Delivered</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-status-error inline-block" /> Failed</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={volume} barSize={18} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 12, fill: colors.mutedText }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: colors.mutedText }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: colors.bgSurface, border: `1px solid ${colors.border}`, borderRadius: 10, fontSize: 12 }}
              />
              <Bar dataKey="delivered" fill={colors.roseRed} radius={[4, 4, 0, 0]} name="Delivered" />
              <Bar dataKey="failed" fill={colors.error} radius={[4, 4, 0, 0]} name="Failed" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* On-Time Rate */}
        <div className="navora-card p-5">
          <div className="mb-5">
            <h2 className="font-heading font-semibold text-espresso text-base">On-Time Rate</h2>
            <p className="text-xs text-navora-muted mt-0.5">Today by hour</p>
          </div>
          <div className="flex items-baseline gap-2 mb-4">
            <span className="text-3xl font-heading font-bold text-espresso">91%</span>
            <span className="text-sm text-status-success flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> +3% vs yesterday
            </span>
          </div>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={onTime}>
              <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
              <XAxis dataKey="hour" tick={{ fontSize: 11, fill: colors.mutedText }} axisLine={false} tickLine={false} />
              <YAxis domain={[80, 100]} tick={{ fontSize: 11, fill: colors.mutedText }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: colors.bgSurface, border: `1px solid ${colors.border}`, borderRadius: 10, fontSize: 12 }}
              />
              <Line type="monotone" dataKey="rate" stroke={colors.terracotta} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom grid: orders table + alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Orders */}
        <div className="xl:col-span-2 navora-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-navora-border">
            <h2 className="font-heading font-semibold text-espresso text-base">Recent Orders</h2>
            <Link to="/orders" className="text-xs text-rose hover:underline">View all →</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-bg-base">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-navora-muted uppercase tracking-wider">Order</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-navora-muted uppercase tracking-wider">Customer</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-navora-muted uppercase tracking-wider">Status</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-navora-muted uppercase tracking-wider">Driver</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-navora-muted uppercase tracking-wider">ETA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navora-border">
                {recentOrders.length === 0 && (
                  <tr><td colSpan={5}><EmptyState title="No recent orders" /></td></tr>
                )}
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-bg-base/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-espresso font-mono text-xs">{order.id}</span>
                      {order.urgent && (
                        <span className="ml-2 text-[10px] font-bold text-status-error bg-red-50 px-1.5 py-0.5 rounded">URGENT</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-espresso">{order.customer}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="px-5 py-3.5 text-navora-muted">{order.driver}</td>
                    <td className="px-5 py-3.5 text-navora-muted font-medium">{order.eta}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Alerts — live from the notifications API */}
        <div className="navora-card overflow-hidden">
          <div className="px-5 py-4 border-b border-navora-border">
            <h2 className="font-heading font-semibold text-espresso text-base">Alerts</h2>
          </div>
          <div className="max-h-96 overflow-y-auto">
            <NotificationList />
          </div>
        </div>
      </div>
    </div>
  );
}

// KPI Card component
function KpiCard({
  label, value, icon, iconBg, change, suffix, danger = false,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  iconBg: string;
  change: number | null;
  suffix: string;
  danger?: boolean;
}) {
  return (
    <div className={`navora-card p-4 ${danger ? 'border-status-warning/40' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg ${iconBg} flex items-center justify-center`}>
          {icon}
        </div>
        {change !== null && (
          <div className={`flex items-center gap-0.5 text-xs font-medium ${change >= 0 ? 'text-status-success' : 'text-status-error'}`}>
            {change >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
            {Math.abs(change)}%
          </div>
        )}
      </div>
      <p className="font-heading text-2xl font-bold text-espresso">{value}</p>
      <p className="text-xs font-semibold text-navora-muted mt-1">{label}</p>
      <p className="text-xs text-navora-muted/70 mt-0.5">{suffix}</p>
    </div>
  );
}
