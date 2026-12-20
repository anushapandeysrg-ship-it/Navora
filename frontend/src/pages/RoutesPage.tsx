import { useQuery } from '@tanstack/react-query';
import { FleetMap } from '../components/map/FleetMap';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { useLiveFleet } from '../hooks/useLiveFleet';
import { fleetApi } from '../services/fleet';
import { humanize } from '../services/format';

export function RoutesPage() {
  const fleet = useLiveFleet();
  const history = useQuery({ queryKey: ['dispatches'], queryFn: fleetApi.history });

  if (fleet.isPending || history.isPending) return <Skeleton className="h-[26rem]" />;
  if (fleet.isError || history.isError) {
    return <ErrorState title="Could not load routes" onRetry={() => { void fleet.refetch(); void history.refetch(); }} />;
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <p className="text-xs text-navora-muted">
        Dark line: distance covered (simulated). Red or pink: planned route. No live traffic data is used.
      </p>
      <div className="navora-card overflow-hidden">
        <FleetMap vehicles={fleet.data.filter((v) => v.trip)} />
      </div>
      <section className="navora-card overflow-x-auto">
        <h2 className="font-heading font-semibold text-base px-4 py-3">Recent routes</h2>
        {history.data.length === 0 ? (
          <EmptyState title="No routes yet" message="A route is planned when an order is dispatched." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-bg-base text-left text-xs uppercase text-navora-muted">
                {['Order', 'Driver', 'Distance', 'Drive time', 'Status'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-navora-border">
              {history.data.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-medium">{d.order.orderNumber}</p>
                    <p className="text-xs text-navora-muted">{d.order.customerName}</p>
                  </td>
                  <td className="px-4 py-3">{d.driver.firstName} {d.driver.lastName}</td>
                  <td className="px-4 py-3">{d.route ? `${d.route.distanceKm.toFixed(1)} km` : '—'}</td>
                  <td className="px-4 py-3">{d.route ? `${d.route.durationMin} min` : '—'}</td>
                  <td className="px-4 py-3">{humanize(d.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
