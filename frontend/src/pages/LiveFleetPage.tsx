import { useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { FleetMap } from '../components/map/FleetMap';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { useLiveFleet } from '../hooks/useLiveFleet';
import { humanize } from '../services/format';

export function LiveFleetPage() {
  const { data, isPending, isError, refetch } = useLiveFleet();
  const [selected, setSelected] = useState<string | null>(null);

  if (isPending) return <Skeleton className="h-[26rem]" />;
  if (isError) return <ErrorState title="Could not load the fleet" onRetry={() => void refetch()} />;
  const moving = data.filter((v) => v.trip).length;

  return (
    <div className="space-y-4 animate-fade-in">
      <p className="text-xs bg-golden/10 border border-golden/30 rounded-lg px-4 py-2">
        <strong>Simulated GPS:</strong> vehicle movement is generated for this demo and runs faster than real time.
        {moving === 0 && <> No deliveries are active. <Link to="/dispatch" className="text-rose underline">Dispatch an order</Link>.</>}
      </p>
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
              <span className="text-xs text-navora-muted">{v.trip ? humanize(v.trip.status) : humanize(v.status)}</span>
            </p>
            <p className="text-xs text-navora-muted mt-1">{v.driver ?? 'No driver'}</p>
            {v.trip && (
              <p className={clsx('text-xs mt-1', v.trip.late && 'text-status-error font-semibold')}>
                {v.trip.orderNumber} · about {v.trip.etaMin} min left{v.trip.late ? ' · running late' : ''}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
