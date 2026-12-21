import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Layers, PackageCheck, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { BatchMap } from '../components/map/BatchMap';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { useRole } from '../hooks/useRole';
import { batchApi, type Batch, type BatchParams, type GenerateResult } from '../services/batches';
import { errorMessage } from '../services/errors';
import { dateTime, humanize } from '../services/format';
import { resourceApi } from '../services/resources';
import type { Driver, Vehicle } from '../types';

const DEFAULTS: BatchParams = { pickupKm: 5, dropoffKm: 4, maxOrders: 5, minSavingPct: 10 };

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-navora-border p-3">
      <p className="text-xs text-navora-muted">{label}</p>
      <p className="font-heading text-lg font-bold">{value}</p>
      {sub && <p className="text-xs text-navora-muted">{sub}</p>}
    </div>
  );
}

function BatchDetail({ batch, canManage, onDone }: { batch: Batch; canManage: boolean; onDone: () => void }) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState<'approve' | 'reject' | null>(null);
  const [note, setNote] = useState('');
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const proposed = batch.status === 'PROPOSED';
  const drivers = useQuery({ queryKey: ['drivers', 'batch'], queryFn: () => resourceApi<Driver>('drivers').list({ limit: 100 }), enabled: canManage && proposed });
  const vehicles = useQuery({ queryKey: ['vehicles', 'batch'], queryFn: () => resourceApi<Vehicle>('vehicles').list({ limit: 100 }), enabled: canManage && proposed });

  const refresh = async () => { await client.invalidateQueries(); };
  const fail = (e: unknown) => toast.error(errorMessage(e));
  const edit = useMutation({ mutationFn: (input: Parameters<typeof batchApi.edit>[1]) => batchApi.edit(batch.id, input), onSuccess: async () => { toast.success('Batch updated and the route planned again'); await refresh(); }, onError: fail });
  const approve = useMutation({ mutationFn: () => batchApi.approve(batch.id), onSuccess: async () => { toast.success(`${batch.orders.length} orders dispatched`); setConfirm(null); onDone(); await refresh(); }, onError: (e) => { fail(e); setConfirm(null); } });
  const reject = useMutation({ mutationFn: () => batchApi.reject(batch.id, note.trim() || undefined), onSuccess: async () => { toast.success('Batch rejected'); setConfirm(null); onDone(); await refresh(); }, onError: fail });

  const load = batch.capacityKg ? Math.min(100, (batch.loadKg / batch.capacityKg) * 100) : 0;

  return (
    <div className="space-y-4">
      <section className="navora-card overflow-hidden">
        <BatchMap path={batch.path} stops={batch.stops} />
        <p className="px-4 py-2 text-xs text-navora-muted">Black circles are pickups, red squares are deliveries, numbered in driving order.</p>
      </section>

      <section className="navora-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading font-bold">{batch.orders.length} orders · {batch.driver ?? 'No driver'} · <span className="font-mono text-sm">{batch.plateNumber ?? ''}</span></h2>
          {!proposed && <span className="status-badge border border-navora-border">{humanize(batch.status)}</span>}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Distance" value={`${batch.distanceKm} km`} sub={`vs ${batch.separateKm} km separately`} />
          <Stat label="Driving time" value={`${batch.durationMin} min`} sub={`vs ${batch.separateMin} min separately`} />
          <Stat label="Estimated saving" value={`${batch.savings.pct}%`} sub={`${batch.savings.km} km · ${batch.savings.min} min`} />
          <Stat label="Load" value={`${Math.round(batch.loadKg)} kg`} sub={`of ${batch.capacityKg ?? '?'} kg`} />
        </div>
        <div className="h-2 rounded bg-bg-muted overflow-hidden" role="progressbar" aria-label="Vehicle load" aria-valuenow={Math.round(load)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-cherry" style={{ width: `${load}%` }} />
        </div>
        <h3 className="text-sm font-semibold">Why these orders together</h3>
        <ul className="list-disc pl-5 text-sm">{batch.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        {batch.warnings.map((w) => <p key={w} className="text-xs"><span className="status-badge bg-gold text-noir mr-1">Note</span>{w}</p>)}
        <p className="text-xs text-navora-muted">Savings compare this plan with the same orders as separate trips from the same start. Both use straight-line distance × 1.3 at 22 km/h, so treat them as estimates. Traffic and loading time are not included.</p>
      </section>

      <section className="navora-card p-4 overflow-x-auto">
        <h3 className="font-heading font-bold mb-2">Stops in order</h3>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-navora-muted"><th className="py-1">#</th><th>Stop</th><th>Order</th><th>ETA</th><th>Deadline</th></tr></thead>
          <tbody>
            {batch.stops.map((s) => (
              <tr key={s.id} className="border-t border-navora-border">
                <td className="py-1.5 font-mono">{s.sequence}</td>
                <td>{s.type === 'PICKUP' ? 'Pick up' : 'Deliver'}</td>
                <td className="font-mono text-xs">{s.orderNumber}</td>
                <td>+{s.etaMin} min</td>
                <td>{s.type === 'DELIVERY' && s.slackMin !== null
                  ? <span className={clsx('status-badge', s.slackMin >= 0 ? 'bg-eggshell text-noir' : 'bg-gold text-noir')}>{s.slackMin >= 0 ? `${s.slackMin} min to spare` : `${-s.slackMin} min late`}</span>
                  : <span className="text-navora-muted">{s.type === 'DELIVERY' ? 'None' : ''}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="navora-card p-4">
        <h3 className="font-heading font-bold mb-2">Orders</h3>
        <ul className="divide-y divide-navora-border text-sm">
          {batch.orders.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                <span className="font-mono text-xs">{o.orderNumber}</span> · {o.customerName}{o.weightKg ? ` · ${o.weightKg} kg` : ''}
                <span className="block text-xs text-navora-muted">{o.pickupAddress} → {o.deliveryAddress}{o.scheduledAt ? ` · due ${dateTime(o.scheduledAt)}` : ''}</span>
              </span>
              {canManage && proposed && (
                <Button variant="ghost" disabled={edit.isPending || batch.orders.length <= 2} title={batch.orders.length <= 2 ? 'A batch needs at least two orders' : undefined}
                  onClick={() => edit.mutate({ removeOrderIds: [o.id] })}>Remove</Button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {canManage && proposed && (
        <section className="navora-card p-4 space-y-3">
          <h3 className="font-heading font-bold">Change driver or vehicle</h3>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Driver" className="navora-input !w-auto" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">Keep {batch.driver}</option>
              {drivers.data?.items.map((d) => <option key={d.id} value={d.id}>{d.firstName} {d.lastName} · {humanize(d.status)}</option>)}
            </select>
            <select aria-label="Vehicle" className="navora-input !w-auto" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              <option value="">Keep {batch.plateNumber}</option>
              {vehicles.data?.items.map((v) => <option key={v.id} value={v.id}>{v.plateNumber} · {v.capacityKg} kg · {humanize(v.status)}</option>)}
            </select>
            <Button variant="tertiary" disabled={(!driverId && !vehicleId) || edit.isPending} onClick={() => edit.mutate({ driverId: driverId || batch.driverId || undefined, vehicleId: vehicleId || undefined })}>Apply</Button>
          </div>
          <p className="text-xs text-navora-muted">The server checks availability and capacity again and plans the route again.</p>
        </section>
      )}

      {canManage && proposed && (
        <div className="flex gap-2">
          <Button onClick={() => setConfirm('approve')}><PackageCheck className="w-4 h-4 inline mr-1" aria-hidden="true" />Approve and dispatch</Button>
          <Button variant="secondary" onClick={() => setConfirm('reject')}>Reject</Button>
        </div>
      )}
      {!canManage && proposed && <p className="text-sm text-navora-muted">Only managers can approve or reject a batch.</p>}
      {batch.decisionNote && <p className="text-sm">Note: {batch.decisionNote}</p>}

      {confirm === 'approve' && (
        <Modal title="Dispatch this batch?" onClose={() => setConfirm(null)}>
          <p className="text-sm">
            This assigns {batch.orders.length} orders to <strong>{batch.driver}</strong> ({batch.plateNumber}) as one trip. The server checks that the orders, driver and vehicle are still free first.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button disabled={approve.isPending} onClick={() => approve.mutate()}>{approve.isPending ? 'Dispatching…' : 'Confirm'}</Button>
          </div>
        </Modal>
      )}
      {confirm === 'reject' && (
        <Modal title="Reject this batch?" onClose={() => setConfirm(null)}>
          <label className="block text-sm font-medium">
            Reason (optional)
            <input className="navora-input mt-1" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="tertiary" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button disabled={reject.isPending} onClick={() => reject.mutate()}>Reject batch</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function BatchingPage() {
  const { canManage, canOperate } = useRole();
  const client = useQueryClient();
  const [params, setParams] = useState<BatchParams>(DEFAULTS);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [view, setView] = useState<'PROPOSED' | 'APPROVED'>('PROPOSED');

  const list = useQuery({ queryKey: ['batches', view], queryFn: () => batchApi.list(view) });
  const generate = useMutation({
    mutationFn: () => batchApi.generate(params),
    onSuccess: async (r) => {
      setResult(r);
      setView('PROPOSED');
      setSelected(r.batches[0]?.id ?? null);
      await client.invalidateQueries({ queryKey: ['batches'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const set = (key: keyof BatchParams) => (e: React.ChangeEvent<HTMLInputElement>) => setParams({ ...params, [key]: Number(e.target.value) });
  const chosen = list.data?.find((b) => b.id === selected) ?? list.data?.[0] ?? null;

  return (
    <div className="space-y-4 animate-fade-in">
      <header className="flex items-start gap-3">
        <Layers className="w-6 h-6 mt-1 text-cherry" aria-hidden="true" />
        <div>
          <h1 className="font-heading text-xl font-bold">Smart batching</h1>
          <p className="text-sm text-navora-muted">Suggests which waiting orders one vehicle can carry together. Nothing is dispatched until a manager approves.</p>
        </div>
      </header>

      {canOperate && (
        <section className="navora-card p-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <label className="text-sm font-medium">Pickups within (km)<input type="number" min={0.5} max={20} step={0.5} className="navora-input mt-1" value={params.pickupKm} onChange={set('pickupKm')} /></label>
            <label className="text-sm font-medium">Drop-offs within (km)<input type="number" min={0.5} max={20} step={0.5} className="navora-input mt-1" value={params.dropoffKm} onChange={set('dropoffKm')} /></label>
            <label className="text-sm font-medium">Most orders per batch<input type="number" min={2} max={8} className="navora-input mt-1" value={params.maxOrders} onChange={set('maxOrders')} /></label>
            <label className="text-sm font-medium">Minimum saving (%)<input type="number" min={0} max={90} className="navora-input mt-1" value={params.minSavingPct} onChange={set('minSavingPct')} /></label>
            <Button disabled={generate.isPending} onClick={() => generate.mutate()}><Sparkles className="w-4 h-4 inline mr-1" aria-hidden="true" />{generate.isPending ? 'Finding batches…' : 'Suggest batches'}</Button>
          </div>
          <p className="mt-2 text-xs text-navora-muted">Suggesting again replaces any proposals that have not been decided.</p>
        </section>
      )}

      {result && (
        <section className="navora-card p-4 text-sm" aria-label="Last run">
          <p>
            <strong>{result.created}</strong> batch(es) proposed · grouping by {result.engine === 'postgis' ? 'PostGIS' : 'the built-in fallback'} · {result.unbatched.length} order(s) left on their own.
          </p>
          {result.unbatched.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-cherry">Why were some orders not batched?</summary>
              <ul className="mt-1 text-xs space-y-0.5">{result.unbatched.map((u) => <li key={u.orderNumber}><span className="font-mono">{u.orderNumber}</span>: {u.reason}</li>)}</ul>
            </details>
          )}
        </section>
      )}

      <div className="flex gap-2" role="tablist" aria-label="Batch lists">
        <Button role="tab" aria-selected={view === 'PROPOSED'} variant={view === 'PROPOSED' ? 'primary' : 'tertiary'} onClick={() => { setView('PROPOSED'); setSelected(null); }}>Proposed</Button>
        <Button role="tab" aria-selected={view === 'APPROVED'} variant={view === 'APPROVED' ? 'primary' : 'tertiary'} onClick={() => { setView('APPROVED'); setSelected(null); }}>Approved</Button>
      </div>

      {list.isPending ? <Skeleton className="h-64" /> : list.isError ? <ErrorState title="Could not load batches" onRetry={() => void list.refetch()} /> : list.data.length === 0 ? (
        <div className="navora-card"><EmptyState title={view === 'PROPOSED' ? 'No proposed batches' : 'No approved batches yet'} message={view === 'PROPOSED' ? 'Choose "Suggest batches" to look for orders that can travel together.' : undefined} /></div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 content-start">
          <ul className="lg:col-span-2 space-y-2 self-start" aria-label="Batches">
            {list.data.map((b) => (
              <li key={b.id}>
                <button type="button" aria-pressed={chosen?.id === b.id} onClick={() => setSelected(b.id)}
                  className={clsx('navora-card w-full text-left p-3', chosen?.id === b.id && 'ring-2 ring-cherry')}>
                  <p className="flex justify-between text-sm font-semibold"><span>{b.orders.length} orders · {b.driver ?? '—'}</span><span className="text-cherry">{b.savings.pct}% less</span></p>
                  <p className="text-xs text-navora-muted">{b.orders.map((o) => o.orderNumber).join(', ')}</p>
                  <p className="text-xs mt-1">{b.distanceKm} km instead of {b.separateKm} km · {Math.round(b.loadKg)}/{b.capacityKg} kg</p>
                </button>
              </li>
            ))}
          </ul>
          <div className="lg:col-span-3">{chosen && <BatchDetail key={chosen.id + chosen.stops.length} batch={chosen} canManage={canManage} onDone={() => setSelected(null)} />}</div>
        </div>
      )}
    </div>
  );
}
