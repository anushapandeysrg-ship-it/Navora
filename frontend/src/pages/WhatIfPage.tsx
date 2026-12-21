import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { CheckCircle2, FlaskConical, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { CountChart } from '../components/ui/CountChart';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { useRole } from '../hooks/useRole';
import { errorMessage } from '../services/errors';
import { dateTime, humanize } from '../services/format';
import { resourceApi } from '../services/resources';
import { simulationApi, type CandidateInput, type SimCandidate, type Simulation } from '../services/simulation';
import { colors } from '../styles/tokens';
import type { Driver, Order, Vehicle } from '../types';

const MAX = 4;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-2 py-1.5 text-sm border-b border-navora-border last:border-0">
      <dt className="text-navora-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function Tag({ tone, children }: { tone: 'good' | 'warn' | 'bad'; children: React.ReactNode }) {
  const style = { good: 'bg-eggshell text-noir', warn: 'bg-gold text-noir', bad: 'bg-cherry text-white' }[tone];
  return <span className={clsx('status-badge', style)}>{children}</span>;
}

function CandidateCard({ c, best, onApprove }: { c: SimCandidate; best: boolean; onApprove: () => void }) {
  const slack = c.deadlineSlackMin;
  return (
    <article className={clsx('navora-card p-4', best && 'ring-2 ring-cherry')} aria-label={`Candidate ${c.driverName}`}>
      <header className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="font-heading font-bold">{c.driverName}</h3>
          <p className="text-xs text-navora-muted font-mono">{c.plateNumber ?? 'No vehicle'}</p>
        </div>
        {best ? <Tag tone="good"><CheckCircle2 className="w-3 h-3" aria-hidden="true" />Best option</Tag>
          : !c.eligible ? <Tag tone="bad"><TriangleAlert className="w-3 h-3" aria-hidden="true" />Not eligible</Tag> : null}
      </header>
      {c.blockers.length > 0 && (
        <ul className="mb-2 rounded bg-cherry/10 p-2 text-xs space-y-1">
          {c.blockers.map((b) => <li key={b}>• {b}</li>)}
        </ul>
      )}
      <dl>
        <Row label="Score">{c.score === null ? '—' : `${c.score} / 100`}</Row>
        <Row label="To pickup">{c.distanceToPickupKm === null ? 'Location unknown' : `${c.distanceToPickupKm} km`} · {c.etaToPickupMin} min</Row>
        <Row label="Delivery leg">{c.deliveryDistanceKm} km · {c.deliveryDurationMin} min</Row>
        <Row label="Estimated delivery">{dateTime(c.estimatedDeliveryAt)}</Row>
        <Row label="Deadline">
          {c.meetsDeadline === null ? 'None set'
            : c.meetsDeadline ? <Tag tone="good">{slack} min to spare</Tag>
            : <Tag tone="warn">{Math.abs(slack ?? 0)} min late</Tag>}
        </Row>
        <Row label="Capacity">
          {c.capacity.vehicleKg === null ? '—' : `${c.capacity.loadKg ?? 0} of ${c.capacity.vehicleKg} kg`} {c.capacity.fits ? '✓' : '✗'}
        </Row>
        <Row label="Extra distance">{c.additionalDistanceKm === null ? '—' : `${c.additionalDistanceKm} km`}</Row>
        <Row label="Workload">{c.workload.activeDeliveries} active · {c.workload.completedLast24h} done in 24 h</Row>
      </dl>
      {c.estimatedRoute && <p className="mt-2 text-xs text-navora-muted">Times are straight-line estimates (routing unavailable).</p>}
      {c.eligible && (
        <Button className="mt-3 w-full" variant={best ? 'primary' : 'tertiary'} onClick={onApprove}>
          Approve this assignment
        </Button>
      )}
    </article>
  );
}

function Impact({ c }: { c: SimCandidate }) {
  if (!c.impact) return null;
  const { before, after } = c.impact.scenario;
  const cards = [
    ['Idle drivers', before.idleDrivers, after.idleDrivers],
    ['Free vehicles', before.freeVehicles, after.freeVehicles],
    ['Vehicles on delivery', `${before.vehiclesOnDelivery}/${before.totalVehicles}`, `${after.vehiclesOnDelivery}/${after.totalVehicles}`],
    ['Waiting orders', before.waitingOrders, after.waitingOrders],
    ['Waiting orders with a feasible driver', before.waitingWithFeasibleDriver, after.waitingWithFeasibleDriver],
    [`${c.driverName}: active deliveries`, before.driverActiveDeliveries, after.driverActiveDeliveries],
  ] as const;
  return (
    <section className="navora-card p-4" aria-label="Impact analysis">
      <h3 className="font-heading font-bold">Impact if you approve {c.driverName}</h3>
      <p className="text-xs text-navora-muted mb-3">Current vs proposed. Deliveries already under way are not touched.</p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {cards.map(([label, a, b]) => (
          <div key={label} className="rounded-lg border border-navora-border p-3">
            <p className="text-xs text-navora-muted">{label}</p>
            <p className="font-heading text-lg font-bold">{a} <span className="text-navora-muted">→</span> {b}</p>
          </div>
        ))}
      </div>
      {c.impact.vehicleTakenFrom && (
        <p className="mt-3 text-sm"><Tag tone="warn">Heads up</Tag> {c.plateNumber} is currently {c.impact.vehicleTakenFrom}'s vehicle.</p>
      )}
      <h4 className="mt-4 text-sm font-semibold">Other pending orders ({c.impact.otherPendingOrders})</h4>
      {c.impact.affectedOrders.length === 0 ? (
        <p className="text-sm text-navora-muted mt-1">None of them gets a worse option.</p>
      ) : (
        <ul className="mt-1 divide-y divide-navora-border text-sm">
          {c.impact.affectedOrders.map((o) => (
            <li key={o.orderNumber} className="py-2">
              <span className="font-mono">{o.orderNumber}</span> · {o.customerName}{' '}
              <Tag tone={o.change === 'worse' ? 'warn' : 'bad'}>
                {o.change === 'no_option' ? 'No driver left' : o.change === 'deadline_at_risk' ? 'Deadline at risk' : 'Weaker match'}
              </Tag>
              {o.before && <span className="block text-xs text-navora-muted">Best now: {o.before.driver} ({o.before.score}){o.after ? ` → ${o.after.driver} (${o.after.score})` : ''}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function WhatIfPage() {
  const { canOperate } = useRole();
  const client = useQueryClient();
  const [orderId, setOrderId] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({}); // driverId -> vehicleId ('' = default)
  const [result, setResult] = useState<Simulation | null>(null);
  const [approving, setApproving] = useState<SimCandidate | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  const orders = useQuery({ queryKey: ['orders', 'whatif'], queryFn: () => resourceApi<Order>('orders').list({ status: 'PENDING', sort: 'priority', limit: 50 }) });
  const drivers = useQuery({ queryKey: ['drivers', 'whatif'], queryFn: () => resourceApi<Driver>('drivers').list({ limit: 100 }) });
  const vehicles = useQuery({ queryKey: ['vehicles', 'whatif'], queryFn: () => resourceApi<Vehicle>('vehicles').list({ limit: 100 }) });

  const run = useMutation({
    mutationFn: (candidates?: CandidateInput[]) => simulationApi.simulate(orderId, candidates),
    onSuccess: (sim) => {
      setResult(sim);
      setFocus(sim.bestIndex === null ? null : sim.candidates[sim.bestIndex]!.driverId);
    },
  });
  const approve = useMutation({
    mutationFn: (c: SimCandidate) => simulationApi.approve(orderId, c),
    onSuccess: async () => {
      setApproving(null);
      setResult(null);
      setOrderId('');
      setPicked({});
      await client.invalidateQueries();
    },
  });

  if (!canOperate) return <EmptyState title="The simulator is not available to viewers" />;
  if (orders.isPending || drivers.isPending || vehicles.isPending) return <Skeleton className="h-64" />;
  if (orders.isError || drivers.isError || vehicles.isError) return <ErrorState title="Could not load data" onRetry={() => { void orders.refetch(); void drivers.refetch(); void vehicles.refetch(); }} />;

  const toggle = (id: string) =>
    setPicked((p) => {
      const next = { ...p };
      if (id in next) delete next[id];
      else if (Object.keys(next).length < MAX) next[id] = '';
      return next;
    });
  const chosen: CandidateInput[] = Object.entries(picked).map(([driverId, vehicleId]) => ({ driverId, ...(vehicleId && { vehicleId }) }));
  const focused = result?.candidates.find((c) => c.driverId === focus) ?? null;
  const chart = result?.candidates.map((c) => ({
    name: c.driverName.split(' ')[0],
    'To pickup (min)': c.etaToPickupMin,
    'Delivery (min)': c.deliveryDurationMin,
  }));

  return (
    <div className="space-y-4 animate-fade-in">
      <header className="flex items-start gap-3">
        <FlaskConical className="w-6 h-6 mt-1 text-cherry" aria-hidden="true" />
        <div>
          <h1 className="font-heading text-xl font-bold">What-if simulator</h1>
          <p className="text-sm text-navora-muted flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" /> Try assignments safely. Nothing changes until you approve one.
          </p>
        </div>
      </header>

      <section className="navora-card p-4 space-y-4">
        <label className="block text-sm font-medium">
          Pending order
          <select className="navora-input mt-1" value={orderId} onChange={(e) => { setOrderId(e.target.value); setResult(null); }}>
            <option value="">Choose an order…</option>
            {orders.data.items.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} · {o.customerName} · {humanize(o.priority)}{o.weightKg ? ` · ${o.weightKg} kg` : ''}
              </option>
            ))}
          </select>
          {orders.data.items.length === 0 && (
            <span className="mt-1 block text-xs text-navora-muted">
              There are no pending orders. Create one on the <Link to="/orders" className="text-cherry underline">Orders</Link> page, then come back.
            </span>
          )}
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Drivers to compare (up to {MAX})</legend>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {drivers.data.items.map((d) => {
              const on = d.id in picked;
              return (
                <div key={d.id} className={clsx('rounded-lg border p-2 text-sm', on ? 'border-cherry bg-cherry/5' : 'border-navora-border')}>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={on} onChange={() => toggle(d.id)} disabled={!on && chosen.length >= MAX} />
                    <span className="font-medium">{d.firstName} {d.lastName}</span>
                    <span className="text-xs text-navora-muted">{humanize(d.status)}</span>
                  </label>
                  {on && (
                    <select
                      aria-label={`Vehicle for ${d.firstName}`}
                      className="navora-input mt-2"
                      value={picked[d.id]}
                      onChange={(e) => setPicked((p) => ({ ...p, [d.id]: e.target.value }))}
                    >
                      <option value="">Default vehicle</option>
                      {vehicles.data.items.map((v) => <option key={v.id} value={v.id}>{v.plateNumber} · {v.capacityKg} kg · {humanize(v.status)}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <Button disabled={!orderId || chosen.length < 1 || run.isPending} onClick={() => run.mutate(chosen)}>
            {run.isPending ? 'Simulating…' : `Simulate ${chosen.length || ''} selected`}
          </Button>
          <Button variant="tertiary" disabled={!orderId || run.isPending} onClick={() => run.mutate(undefined)}>
            Compare top recommendations
          </Button>
        </div>
        {run.isError && <p role="alert" className="text-sm text-cherry">{errorMessage(run.error)}</p>}
      </section>

      {result && (
        <>
          <p className="text-sm flex items-center gap-2"><Tag tone="good">Read-only</Tag>{result.note}</p>
          {result.warnings.map((w) => <p key={w} className="text-sm flex items-center gap-2"><Tag tone="warn">Note</Tag>{w}</p>)}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {result.candidates.map((c, i) => (
              <div key={`${c.driverId}-${c.vehicleId}`} onClick={() => setFocus(c.driverId)} className={clsx(focus === c.driverId && 'rounded-xl outline outline-2 outline-gold')}>
                <CandidateCard c={c} best={i === result.bestIndex} onApprove={() => setApproving(c)} />
              </div>
            ))}
          </div>

          {result.candidates.length > 1 && (
            <section className="navora-card p-4">
              <h3 className="font-heading font-bold mb-2">Travel time comparison</h3>
              <CountChart data={chart!} x="name" bars={[
                { key: 'To pickup (min)', name: 'To pickup (min)', color: colors.cherry },
                { key: 'Delivery (min)', name: 'Delivery (min)', color: colors.iron },
              ]} />
            </section>
          )}
          {focused && <Impact c={focused} />}
        </>
      )}

      {approving && (
        <Modal title="Approve this assignment?" onClose={() => setApproving(null)}>
          <p className="text-sm">
            Assign <strong>{approving.driverName}</strong> with <strong>{approving.plateNumber}</strong> to {result?.order.orderNumber}.
            The server checks again that the order, driver and vehicle are still free.
          </p>
          {approve.isError && <p role="alert" className="mt-3 text-sm text-cherry">{errorMessage(approve.error)}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="tertiary" onClick={() => setApproving(null)}>Cancel</Button>
            <Button disabled={approve.isPending} onClick={() => approve.mutate(approving)}>{approve.isPending ? 'Assigning…' : 'Confirm'}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
