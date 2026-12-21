import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { errorMessage } from '../../services/errors';
import { Candidate, fleetApi } from '../../services/fleet';
import { dateTime } from '../../services/format';
import { RoutePreview } from '../map/RoutePreview';
import { WhyPanel } from './WhyPanel';
import { inputClass } from '../resource/FormModal';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';

export function DispatchPanel({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const client = useQueryClient();
  const [routeOption, setRouteOption] = useState(0);
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const options = useQuery({ queryKey: ['dispatch-options', orderId], queryFn: () => fleetApi.options(orderId) });
  const routes = useQuery({ queryKey: ['route-options', orderId], queryFn: () => fleetApi.routeOptions(orderId), staleTime: Infinity });
  const history = useQuery({ queryKey: ['assignments', orderId], queryFn: () => fleetApi.assignments(orderId) });

  const fail = (err: unknown) => {
    toast.error(errorMessage(err));
  };
  const assign = useMutation({
    mutationFn: (choice: { driverId: string; vehicleId?: string }) => fleetApi.assign({ orderId, routeOption, ...choice, ...(overrideReason.trim() && { overrideReason: overrideReason.trim() }) }),
    onSuccess: async () => {
      toast.success('Order dispatched');
      onDone();
      await client.invalidateQueries();
    },
    onError: fail,
  });
  const reject = useMutation({
    mutationFn: (id: string) => fleetApi.reject(orderId, id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['dispatch-options', orderId] }),
    onError: fail,
  });

  if (options.isPending) return <Skeleton className="h-64" />;
  if (options.isError) return <ErrorState title="Could not load drivers" message={errorMessage(options.error)} />;
  const { candidates, drivers, vehicles, rejectedCount, reassigning } = options.data;
  const [best, ...others] = candidates;
  const verb = reassigning ? 'Reassign' : 'Accept';

  const summary = (c: Candidate) =>
    `${c.plateNumber} · ${c.distanceKm === null ? 'location unknown' : `${c.distanceKm} km to pickup, about ${c.etaToPickupMin} min`} · score ${c.score}/100`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="navora-card p-3"><p className="font-heading text-xl font-bold text-noir">{drivers.length}</p><p className="text-xs text-navora-muted">Available drivers</p></div>
        <div className="navora-card p-3"><p className="font-heading text-xl font-bold text-noir">{vehicles.length}</p><p className="text-xs text-navora-muted">Vehicles that fit the load</p></div>
      </div>

      <section className="navora-card overflow-hidden">
        <h2 className="font-heading font-semibold px-4 py-3 bg-noir text-white">Recommendation</h2>
        {!best ? (
          <EmptyState
            title="No suitable recommendation"
            message={rejectedCount ? 'All suggestions were rejected. Choose manually below.' : 'No available driver has a free vehicle that can carry this load.'}
          />
        ) : (
          <div className="p-4 border-l-4 border-cherry">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">{best.name}</p>
                <p className="text-sm font-mono text-navora-muted">{best.plateNumber}</p>
              </div>
              <p className="text-right">
                <span className="font-heading text-2xl font-bold text-cherry">{best.score}</span>
                <span className="text-xs text-navora-muted">/100 score</span>
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-2 mt-3">
              {[
                ['Distance to pickup', best.distanceKm === null ? 'Unknown' : `${best.distanceKm} km`],
                ['Arrival at pickup', best.etaToPickupMin === null ? 'Unknown' : `${best.etaToPickupMin} min`],
                ['Vehicle capacity', `${best.capacityKg} kg`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md bg-bg-muted p-2">
                  <dt className="text-[11px] text-navora-muted">{label}</dt>
                  <dd className="text-sm font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {best.meetsDeadline === false && (
              <p className="mt-3 flex items-center gap-2 rounded-md bg-gold px-3 py-2 text-xs font-semibold text-noir">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" /> This driver is unlikely to meet the deadline.
              </p>
            )}
            <ul className="list-disc pl-5 mt-2 text-sm">
              {best.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <div className="flex gap-2 mt-3">
              <Button disabled={assign.isPending} onClick={() => assign.mutate({ driverId: best.driverId })}>{verb}</Button>
              <Button variant="secondary" disabled={reject.isPending} onClick={() => reject.mutate(best.driverId)}>Reject</Button>
            </div>
          </div>
        )}
        {others.length > 0 && (
          <ul className="px-4 divide-y divide-navora-border border-t border-navora-border">
            {others.map((c) => (
              <li key={c.driverId} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="text-sm font-medium">{c.name}</p>
                  <p className="text-xs text-navora-muted">{summary(c)}</p>
                </div>
                <Button variant="ghost" disabled={assign.isPending} onClick={() => assign.mutate({ driverId: c.driverId })}>Choose</Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <WhyPanel orderId={orderId} />

      <section className="navora-card p-4">
        <h2 className="font-heading font-semibold mb-2">Choose manually</h2>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Driver" className={`${inputClass} !w-auto`} value={driverId} onChange={(e) => setDriverId(e.target.value)}>
            <option value="">Select driver</option>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select aria-label="Vehicle" className={`${inputClass} !w-auto`} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">Driver&apos;s own vehicle</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plateNumber} ({v.capacityKg} kg)</option>)}
          </select>
          <Button
            disabled={!driverId || assign.isPending}
            onClick={() => assign.mutate({ driverId, vehicleId: vehicleId || undefined })}
          >
            Assign
          </Button>
        </div>
        {candidates.length > 0 && (
          <label className="block mt-3 text-xs font-medium">
            Reason for not taking the top recommendation (optional, kept in the audit log)
            <input className={`${inputClass} mt-1`} maxLength={300} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />
          </label>
        )}
      </section>

      <section className="navora-card overflow-hidden">
        <h2 className="font-heading font-semibold px-4 py-3">Delivery route</h2>
        {routes.isPending ? (
          <Skeleton className="h-56" />
        ) : routes.isError ? (
          <ErrorState title="Could not load routes" onRetry={() => void routes.refetch()} />
        ) : (
          <>
            <RoutePreview options={routes.data} selected={routeOption} />
            <div className="flex flex-wrap gap-2 p-3">
              {routes.data.map((r, i) => (
                <Button key={i} variant={i === routeOption ? 'primary' : 'tertiary'} onClick={() => setRouteOption(i)}>
                  Route {i + 1}: {r.distanceKm.toFixed(1)} km, {r.durationMin} min
                </Button>
              ))}
            </div>
            <p className="px-4 pb-3 text-xs text-navora-muted">
              {routes.data[0]?.straight
                ? 'The routing service is unavailable, so this is a straight-line estimate.'
                : 'Times are typical driving times without live traffic.'}
              {routes.data.length === 1 && ' No alternative route was offered for this trip.'}
            </p>
          </>
        )}
      </section>

      {!!history.data?.length && (
        <section className="navora-card p-4">
          <h2 className="font-heading font-semibold mb-2">Assignment history</h2>
          <ul className="space-y-1 text-sm">
            {history.data.map((h) => (
              <li key={h.id}>
                {h.action} {h.driver} ({h.plate})
                <span className="text-xs text-navora-muted"> · {dateTime(h.createdAt)} by {h.by}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
