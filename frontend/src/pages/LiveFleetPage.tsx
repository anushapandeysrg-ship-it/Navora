import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Pause, Play } from 'lucide-react';
import toast from 'react-hot-toast';
import { FleetMap } from '../components/map/FleetMap';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { useLiveFleet } from '../hooks/useLiveFleet';
import { useRole } from '../hooks/useRole';
import { errorMessage } from '../services/errors';
import { fleetApi } from '../services/fleet';
import { humanize, updatedAt, vehicleStatus } from '../services/format';

export function LiveFleetPage() {
  const { data, isPending, isError, refetch, connected } = useLiveFleet();
  const { canOperate } = useRole();
  const client = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Keeps "updated 5s ago" current
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const history = useQuery({ queryKey: ['dispatches'], queryFn: fleetApi.history });
  const simulation = useQuery({ queryKey: ['simulation'], queryFn: fleetApi.simulation });
  const toggle = useMutation({
    mutationFn: (running: boolean) => fleetApi.setSimulation(running),
    onSuccess: () => client.invalidateQueries(),
    onError: (err) => {
      toast.error(errorMessage(err));
    },
  });

  if (isPending) return <Skeleton className="h-[26rem]" />;
  if (isError) return <ErrorState title="Could not load the fleet" onRetry={() => void refetch()} />;
  const moving = data.filter((v) => v.trip).length;
  const running = simulation.data?.running;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center gap-3 bg-gold/15 border border-gold rounded-lg px-4 py-2">
        <p className="text-xs flex-1 min-w-[14rem]">
          <strong>Simulated GPS:</strong> movement is generated for this demo and runs faster than real time.
          {moving === 0 && <> No deliveries are active. <Link to="/dispatch" className="text-cherry font-semibold underline">Dispatch an order</Link>.</>}
        </p>
        <span className="text-xs text-navora-muted" role="status">
          {running === false ? 'Simulation stopped' : connected ? 'Live updates connected' : 'Reconnecting, refreshing every 15s'}
        </span>
        {canOperate && running !== undefined && (
          <Button variant="tertiary" disabled={toggle.isPending} onClick={() => toggle.mutate(!running)}>
            {running ? <><Pause className="w-4 h-4" /> Stop simulation</> : <><Play className="w-4 h-4" /> Start simulation</>}
          </Button>
        )}
      </div>

      <div className="navora-card overflow-hidden">
        <FleetMap vehicles={data} selectedId={selected} onSelect={setSelected} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {data.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={selected === v.id}
            onClick={() => setSelected(selected === v.id ? null : v.id)}
            className={clsx('navora-card p-3 text-left transition-shadow hover:shadow-md', selected === v.id && 'ring-2 ring-cherry')}
          >
            <p className="flex justify-between text-sm font-medium">
              <span className="font-mono">{v.plateNumber}</span>
              <span className="text-xs text-navora-muted">{vehicleStatus(v)}</span>
            </p>
            <p className="text-xs mt-1">{v.driver ?? 'No driver'}</p>
            {v.trip ? (
              <>
                <p className="text-xs mt-1">{v.trip.orderNumber} · {v.trip.customerName} · {humanize(v.trip.status)}{v.trip.batchOrders && v.trip.batchOrders > 1 ? ` · batch of ${v.trip.batchOrders} orders` : ''}</p>
                <div className="h-1.5 rounded bg-navora-border mt-2" role="progressbar" aria-label="Trip progress" aria-valuenow={v.trip.progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded bg-cherry" style={{ width: `${v.trip.progress}%` }} />
                </div>
                <p className={clsx('text-xs mt-1', v.trip.late && 'w-fit rounded bg-gold px-1.5 text-noir font-semibold')}>
                  About {v.trip.etaMin} min of driving left{v.trip.late ? ' · running late' : ''}
                </p>
              </>
            ) : (
              <p className="text-xs text-navora-muted mt-1">No current delivery</p>
            )}
            <p className="text-[11px] text-navora-muted mt-2">{updatedAt(v.lastLocationAt, now)}</p>
          </button>
        ))}
      </div>

      <section className="navora-card overflow-x-auto">
        <h2 className="font-heading font-semibold text-sm px-4 py-3">Recent routes</h2>
        {history.isPending ? (
          <Skeleton className="h-24" />
        ) : history.isError ? (
          <ErrorState title="Could not load routes" onRetry={() => void history.refetch()} />
        ) : history.data.length === 0 ? (
          <EmptyState title="No routes yet" message="A route is planned when an order is dispatched." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>{['Order', 'Driver', 'Distance', 'Drive time', 'Status'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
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
                  <td className="px-4 py-3"><span className="status-badge bg-iron text-white">{humanize(d.status)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
