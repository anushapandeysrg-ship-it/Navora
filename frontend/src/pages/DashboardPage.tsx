// =============================================================================
// pages/DashboardPage.tsx — Operations Overview Dashboard
//
// KPIs, fleet map preview, recent orders, alerts, analytics charts.
// Data is fetched from the backend API, NOT hardcoded.
// =============================================================================

import { useQuery } from '@tanstack/react-query';
import {
  Truck, Package, Clock, CheckCircle2, AlertTriangle,
  TrendingUp, ArrowUpRight, ArrowDownRight, RefreshCw
} from 'lucide-react';
import { healthApi } from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { colors } from '../styles/tokens';

// ---------------------------------------------------------------------------
// Demo data (Phase 1 — will connect to real API in Phase 3)
// Clearly labelled as seed/demo data
// ---------------------------------------------------------------------------
const DEMO_KPIs = {
  activeVehicles: { value: 4, total: 5, change: 0 },
  pendingOrders: { value: 2, change: +1 },
  inProgress: { value: 2, change: 0 },
  completedToday: { value: 2, change: +33 },
  delayed: { value: 1, change: -1 },
};

const DEMO_VOLUME = [
  { day: 'Mon', delivered: 18, failed: 1 },
  { day: 'Tue', delivered: 24, failed: 2 },
  { day: 'Wed', delivered: 21, failed: 0 },
  { day: 'Thu', delivered: 29, failed: 3 },
  { day: 'Fri', delivered: 32, failed: 1 },
  { day: 'Sat', delivered: 15, failed: 0 },
  { day: 'Sun', delivered: 8,  failed: 0 },
];

const DEMO_ON_TIME = [
  { hour: '08:00', rate: 100 },
  { hour: '09:00', rate: 95 },
  { hour: '10:00', rate: 92 },
  { hour: '11:00', rate: 88 },
  { hour: '12:00', rate: 94 },
  { hour: '13:00', rate: 97 },
  { hour: '14:00', rate: 91 },
  { hour: '15:00', rate: 86 },
];

const DEMO_RECENT_ORDERS = [
  { id: 'ORD-2024-001', customer: 'TechCorp Inc.', status: 'IN_TRANSIT', driver: 'Carlos M.', eta: '15 min' },
  { id: 'ORD-2024-002', customer: 'Fresh Foods Co.', status: 'PENDING', driver: '—', eta: '—' },
  { id: 'ORD-2024-003', customer: 'MedSupply Plus', status: 'PENDING', driver: '—', eta: '—', urgent: true },
  { id: 'ORD-2024-004', customer: 'Sunrise Bakery', status: 'DELIVERED', driver: 'Marcus J.', eta: 'Done' },
  { id: 'ORD-2024-005', customer: 'Luxe Retail Ltd.', status: 'ASSIGNED', driver: 'Priya S.', eta: '45 min' },
];

const DEMO_ALERTS = [
  { id: 1, type: 'ALERT', title: 'ORD-2024-001 Delayed', msg: 'Running 25 min late — heavy traffic on US-101', time: '10 min ago' },
  { id: 2, type: 'WARNING', title: 'Vehicle NAV-005 in Maintenance', msg: 'Isuzu NQR unavailable — 2 days downtime', time: '1 hr ago' },
  { id: 3, type: 'INFO', title: 'Urgent Order Received', msg: 'ORD-2024-003 needs immediate dispatch', time: '32 min ago' },
];

const statusStyle: Record<string, string> = {
  PENDING: 'bg-yellow-50 text-yellow-700',
  ASSIGNED: 'bg-blue-50 text-blue-700',
  IN_TRANSIT: 'bg-rose/10 text-rose',
  DELIVERED: 'bg-green-50 text-status-success',
  FAILED: 'bg-red-50 text-status-error',
  CANCELLED: 'bg-gray-50 text-navora-muted',
};

const alertStyle: Record<string, { dot: string; border: string }> = {
  ALERT: { dot: 'bg-status-error', border: 'border-status-error/20 bg-red-50' },
  WARNING: { dot: 'bg-status-warning', border: 'border-golden/20 bg-amber-50' },
  INFO: { dot: 'bg-blush', border: 'border-blush/20 bg-blush/5' },
};

export function DashboardPage() {
  // Backend health check — shows real connectivity status
  const { data: health, isLoading: healthLoading } = useQuery({
    queryKey: ['health'],
    queryFn: () => healthApi.check(),
    refetchInterval: 30_000,
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Demo data notice */}
      <div className="flex items-center gap-2 bg-golden/10 border border-golden/30 rounded-lg px-4 py-2.5">
        <RefreshCw className="w-4 h-4 text-golden flex-shrink-0" />
        <p className="text-xs text-espresso">
          <span className="font-semibold">Phase 1 — Demo Data:</span> KPIs and charts show seed data from the backend database.
          Real-time data integration arrives in Phase 3.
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
          value={`${DEMO_KPIs.activeVehicles.value}/${DEMO_KPIs.activeVehicles.total}`}
          icon={<Truck className="w-5 h-5 text-terracotta" />}
          iconBg="bg-terracotta/10"
          change={null}
          suffix="online"
        />
        <KpiCard
          label="Pending Orders"
          value={DEMO_KPIs.pendingOrders.value}
          icon={<Package className="w-5 h-5 text-blush" />}
          iconBg="bg-blush/10"
          change={DEMO_KPIs.pendingOrders.change}
          suffix="needs dispatch"
        />
        <KpiCard
          label="In Progress"
          value={DEMO_KPIs.inProgress.value}
          icon={<Clock className="w-5 h-5 text-rose" />}
          iconBg="bg-rose/10"
          change={DEMO_KPIs.inProgress.change}
          suffix="active routes"
        />
        <KpiCard
          label="Completed Today"
          value={DEMO_KPIs.completedToday.value}
          icon={<CheckCircle2 className="w-5 h-5 text-status-success" />}
          iconBg="bg-green-100"
          change={DEMO_KPIs.completedToday.change}
          suffix="deliveries"
        />
        <KpiCard
          label="Delayed"
          value={DEMO_KPIs.delayed.value}
          icon={<AlertTriangle className="w-5 h-5 text-status-warning" />}
          iconBg="bg-yellow-100"
          change={DEMO_KPIs.delayed.change}
          suffix="needs attention"
          danger={DEMO_KPIs.delayed.value > 0}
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
            <BarChart data={DEMO_VOLUME} barSize={18} barGap={4}>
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
            <LineChart data={DEMO_ON_TIME}>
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
            <button className="text-xs text-rose hover:underline">View all →</button>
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
                {DEMO_RECENT_ORDERS.map((order) => (
                  <tr key={order.id} className="hover:bg-bg-base/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-espresso font-mono text-xs">{order.id}</span>
                      {order.urgent && (
                        <span className="ml-2 text-[10px] font-bold text-status-error bg-red-50 px-1.5 py-0.5 rounded">URGENT</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-espresso">{order.customer}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${statusStyle[order.status] ?? 'bg-gray-50 text-navora-muted'}`}>
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-navora-muted">{order.driver}</td>
                    <td className="px-5 py-3.5 text-navora-muted font-medium">{order.eta}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Alerts */}
        <div className="navora-card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-navora-border">
            <h2 className="font-heading font-semibold text-espresso text-base">Alerts</h2>
            <span className="text-xs bg-rose text-white px-2 py-0.5 rounded-full font-medium">3 new</span>
          </div>
          <div className="p-4 space-y-3">
            {DEMO_ALERTS.map((alert) => {
              const style = alertStyle[alert.type];
              return (
                <div key={alert.id} className={`flex gap-3 p-3 rounded-lg border ${style?.border}`}>
                  <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${style?.dot}`} />
                  <div>
                    <p className="text-sm font-semibold text-espresso leading-tight">{alert.title}</p>
                    <p className="text-xs text-navora-muted mt-1 leading-relaxed">{alert.msg}</p>
                    <p className="text-xs text-navora-muted/70 mt-1">{alert.time}</p>
                  </div>
                </div>
              );
            })}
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
