import { useDashboard } from '../hooks/useDashboard';
import { CountChart } from '../components/ui/CountChart';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { humanize } from '../services/format';
import { colors } from '../styles/tokens';

export function AnalyticsPage() {
  const { data, isPending, isError, refetch } = useDashboard();
  if (isPending) return <Skeleton className="h-64" />;
  if (isError) return <ErrorState title="Could not load analytics" onRetry={() => void refetch()} />;

  const charts = [
    { title: 'Orders by status', rows: data.byStatus, color: colors.cherry },
    { title: 'Orders by priority', rows: data.byPriority, color: colors.iron },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {charts.map((c) => (
          <section key={c.title} className="navora-card p-5">
            <h2 className="font-heading font-semibold text-base mb-4">{c.title}</h2>
            {c.rows.length === 0 ? (
              <EmptyState title="No orders yet" />
            ) : (
              <CountChart
                data={c.rows.map((r) => ({ label: humanize(r.name), count: r.count }))}
                x="label"
                bars={[{ key: 'count', name: 'Orders', color: c.color }]}
              />
            )}
          </section>
        ))}
      </div>

      <section className="navora-card overflow-x-auto">
        <h2 className="font-heading font-semibold text-base px-5 py-4">Top drivers</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-bg-base text-left text-xs uppercase text-navora-muted">
              <th className="px-5 py-3">Driver</th>
              <th className="px-5 py-3">Deliveries</th>
              <th className="px-5 py-3">On time</th>
              <th className="px-5 py-3">Rating</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navora-border">
            {data.topDrivers.map((d) => (
              <tr key={d.id}>
                <td className="px-5 py-3 font-medium">{d.firstName} {d.lastName}</td>
                <td className="px-5 py-3">{d.totalDeliveries}</td>
                <td className="px-5 py-3">
                  {d.totalDeliveries ? (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 rounded bg-navora-border" aria-hidden="true">
                        <div className="h-full rounded bg-iron" style={{ width: `${(d.onTimeDeliveries / d.totalDeliveries) * 100}%` }} />
                      </div>
                      {Math.round((d.onTimeDeliveries / d.totalDeliveries) * 100)}%
                    </div>
                  ) : '—'}
                </td>
                <td className="px-5 py-3">{d.rating.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
