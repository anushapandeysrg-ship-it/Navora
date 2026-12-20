import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Pause, Play } from 'lucide-react';
import toast from 'react-hot-toast';
import { FleetMap } from '../components/map/FleetMap';
import { Button } from '../components/ui/Button';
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
      <div className="flex flex-wrap items-center gap-3 bg-golden/10 border border-golden/30 rounded-lg px-4 py-2">
        <p className="text-xs flex-1 min-w-[14rem]">
          <strong>Simulated GPS:</strong> movement is generated for this demo and runs faster than real time.
          {moving === 0 && <> No deliveries are active. <Link to="/dispatch" className="text-rose underline">Dispatch an order</Link>.</>}
        </p>
        <span className="text-xs text-navora-muted" role="status">
          {running === false ? 'Simulation stopped' : connected ? 'Live updates connected' : 'Reconnecting, refreshing every 15s'}
        </span>
        {canOperate && running !== undefined && (
          <Button variant="secondary" disabled={toggle.isPending} onClick={() => toggle.mutate(!running)}>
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
            className={clsx('navora-card p-3 text-left', selected === v.id && 'ring-2 ring-rose')}
          >
            <p className="flex justify-between text-sm font-medium">
              <span className="font-mono">{v.plateNumber}</span>
              <span className="text-xs text-navora-muted">{vehicleStatus(v)}</span>
            </p>
            <p className="text-xs mt-1">{v.driver ?? 'No driver'}</p>
            {v.trip ? (
              <>
                <p className="text-xs mt-1">{v.trip.orderNumber} · {v.trip.customerName} · {humanize(v.trip.status)}</p>
                <div className="h-1.5 rounded bg-navora-border mt-2" role="progressbar" aria-label="Trip progress" aria-valuenow={v.trip.progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded bg-rose" style={{ width: `${v.trip.progress}%` }} />
                </div>
                <p className={clsx('text-xs mt-1', v.trip.late && 'text-status-error font-semibold')}>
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
    </div>
  );
}
