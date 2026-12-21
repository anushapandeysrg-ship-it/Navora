import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { explainApi, type Weights } from '../../services/explain';
import { errorMessage } from '../../services/errors';
import { dateTime } from '../../services/format';
import { useRole } from '../../hooks/useRole';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';

const FIELDS: { key: keyof Weights; label: string; help: string }[] = [
  { key: 'distance', label: 'Distance to pickup', help: 'Closer vehicles score higher' },
  { key: 'record', label: 'On-time record', help: 'Past on-time deliveries' },
  { key: 'capacity', label: 'Vehicle fit', help: 'Avoids sending a huge vehicle for a small load' },
  { key: 'deadline', label: 'Deadline', help: 'Full points only if the deadline looks reachable' },
  { key: 'fairness', label: 'Workload balance', help: 'Drivers with fewer recent assignments score higher. Off by default' },
];

export function ScoringRules() {
  const { canManage } = useRole();
  const client = useQueryClient();
  const weights = useQuery({ queryKey: ['weights'], queryFn: explainApi.weights });
  const fairness = useQuery({ queryKey: ['fairness'], queryFn: () => explainApi.fairness(7) });
  const [draft, setDraft] = useState<Weights | null>(null);
  const current = draft ?? weights.data;
  const total = current ? Object.values(current).reduce((a, b) => a + b, 0) : 0;

  const done = async (w: Weights, message: string) => {
    toast.success(message);
    setDraft(null);
    client.setQueryData(['weights'], w);
    await client.invalidateQueries({ queryKey: ['explain'] });
  };
  const save = useMutation({ mutationFn: () => explainApi.saveWeights(current!), onSuccess: (w) => done(w, 'Scoring rules saved'), onError: (e) => toast.error(errorMessage(e)) });
  const reset = useMutation({ mutationFn: explainApi.resetWeights, onSuccess: (w) => done(w, 'Back to the default rules'), onError: (e) => toast.error(errorMessage(e)) });

  if (weights.isPending || fairness.isPending) return <Skeleton className="h-64" />;
  if (weights.isError || fairness.isError) return <ErrorState title="Could not load scoring rules" onRetry={() => { void weights.refetch(); void fairness.refetch(); }} />;
  const f = fairness.data;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-fade-in content-start">
      <section className="navora-card p-4 space-y-3">
        <h2 className="font-heading font-bold">Scoring rules</h2>
        <p className="text-sm text-navora-muted">
          A driver must first pass every eligibility check (available, vehicle free and in service, enough capacity). These weights only rank the drivers who pass. Priority orders move 15 points from on-time record to distance.
        </p>
        {FIELDS.map(({ key, label, help }) => (
          <label key={key} className="block text-sm">
            <span className="flex justify-between font-medium"><span>{label}</span><span className="font-mono">{current![key]}</span></span>
            <input type="range" min={0} max={100} step={5} aria-label={label} className="w-full accent-cherry" disabled={!canManage}
              value={current![key]} onChange={(e) => setDraft({ ...current!, [key]: Number(e.target.value) })} />
            <span className="text-xs text-navora-muted">{help}</span>
          </label>
        ))}
        <p className={total === 100 ? 'text-sm' : 'text-sm font-semibold text-cherry'} role="status">Total: {total} / 100{total !== 100 && ' (must be exactly 100)'}</p>
        {canManage ? (
          <div className="flex gap-2">
            <Button disabled={total !== 100 || !draft || save.isPending} onClick={() => save.mutate()}>Save</Button>
            <Button variant="tertiary" disabled={reset.isPending} onClick={() => reset.mutate()}>Reset to defaults</Button>
          </div>
        ) : <p className="text-xs text-navora-muted">Only managers can change the rules.</p>}
      </section>

      <section className="navora-card p-4 space-y-3 min-w-0">
        <h2 className="font-heading font-bold">Fairness and decisions, last {f.days} days</h2>
        <p className="text-sm">
          {f.decisions.total === 0 ? 'No assignments recorded with decision details yet.'
            : `Managers followed the top recommendation ${f.decisions.followedPct}% of the time (${f.decisions.followedTop} of ${f.decisions.total}). ${f.decisions.overridden} override(s), ${f.decisions.withReason} with a reason.`}
        </p>
        {f.perDriver.length === 0 ? <p className="text-sm text-navora-muted">No drivers yet.</p> : (
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-navora-muted"><th className="py-1">Driver</th><th>Assignments</th><th>Share</th><th>vs even</th></tr></thead>
            <tbody>
              {f.perDriver.map((d) => (
                <tr key={d.driverId} className="border-t border-navora-border">
                  <td className="py-1">{d.name}</td><td>{d.assignments}</td><td>{d.sharePct}%</td>
                  <td>{d.deviationPct > 0 ? '+' : ''}{d.deviationPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        {f.decisions.recentOverrides.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-1">Recent overrides</h3>
            <ul className="text-xs space-y-1">
              {f.decisions.recentOverrides.map((o) => (
                <li key={`${o.orderNumber}-${o.at}`}>{o.orderNumber} to {o.chosen ?? 'a driver'} · {o.reason ?? 'no reason given'} <span className="text-navora-muted">({dateTime(o.at)})</span></li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-xs text-navora-muted">{f.note}</p>
      </section>
    </div>
  );
}
