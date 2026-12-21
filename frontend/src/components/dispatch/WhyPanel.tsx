import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { CheckCircle2, ChevronDown, XCircle } from 'lucide-react';
import { explainApi, type ExplainedCandidate } from '../../services/explain';
import { errorMessage } from '../../services/errors';
import { Skeleton } from '../ui/Skeleton';

function Bar({ points, weight }: { points: number; weight: number }) {
  return (
    <div className="h-2 rounded bg-bg-muted overflow-hidden" role="presentation">
      <div className="h-full bg-cherry" style={{ width: `${weight ? Math.min(100, (points / weight) * 100) : 0}%` }} />
    </div>
  );
}

function Card({ c }: { c: ExplainedCandidate }) {
  return (
    <div className="space-y-3 text-sm">
      <p>{c.summary}</p>
      <section aria-label={`Score factors for ${c.name}`}>
        <h4 className="font-semibold mb-1">Score: {c.score} / 100</h4>
        <ul className="space-y-2">
          {c.factors.filter((f) => f.weight > 0).map((f) => (
            <li key={f.key}>
              <div className="flex justify-between text-xs"><span>{f.label}</span><span className="font-mono">{f.points} / {f.weight}</span></div>
              <Bar points={f.points} weight={f.weight} />
              <p className="text-xs text-navora-muted">{f.detail}</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label={`Eligibility checks for ${c.name}`}>
        <h4 className="font-semibold mb-1">Eligibility (checked first)</h4>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 text-xs">
          {c.eligibility.checks.map((k) => (
            <li key={k.key} className="flex items-start gap-1 py-0.5">
              {k.passed ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-label="Passed" /> : <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-cherry" aria-label="Failed" />}
              <span>{k.label}: <span className="text-navora-muted">{k.detail}</span></span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function WhyPanel({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<string>('');
  const [compare, setCompare] = useState<string[]>([]);
  const q = useQuery({ queryKey: ['explain', orderId], queryFn: () => explainApi.explain(orderId), enabled: open });
  const data = q.data;
  const shown = data?.candidates.find((c) => c.driverId === (view || data.candidates[0]?.driverId));
  const picked = data?.candidates.filter((c) => compare.includes(c.driverId)) ?? [];
  const toggle = (id: string) => setCompare((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 3 ? [...p, id] : p));

  return (
    <section className="navora-card overflow-hidden">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-4 py-3 font-heading font-semibold">
        Why this recommendation?
        <ChevronDown className={clsx('w-4 h-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-navora-border pt-3">
          {q.isPending ? <Skeleton className="h-32" /> : q.isError ? <p role="alert" className="text-sm text-cherry">{errorMessage(q.error)}</p> : !data ? null : (
            <>
              <p className="text-xs text-navora-muted">{data.rule}</p>
              <p className="text-xs">
                Weights: {Object.entries(data.weights.effective).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`).join(' · ')}
                {data.weights.priorityShift && ' (priority order: distance counts for more)'}
                {!data.weights.usingDefaults && ' · custom scoring rules'}
              </p>
              {data.candidates.length === 0 ? <p className="text-sm">Nobody passed the eligibility checks.</p> : (
                <>
                  <div className="flex flex-wrap gap-2" role="tablist" aria-label="Candidates">
                    {data.candidates.map((c) => (
                      <div key={c.driverId} className="flex items-center gap-1">
                        <button type="button" role="tab" aria-selected={shown?.driverId === c.driverId} onClick={() => setView(c.driverId)}
                          className={clsx('rounded-full border px-3 py-1 text-xs', shown?.driverId === c.driverId ? 'bg-noir text-white border-noir' : 'border-navora-border')}>
                          #{c.rank} {c.name} · {c.score}
                        </button>
                        <input type="checkbox" aria-label={`Compare ${c.name}`} checked={compare.includes(c.driverId)} onChange={() => toggle(c.driverId)} />
                      </div>
                    ))}
                  </div>
                  {shown && <Card c={shown} />}
                  {picked.length >= 2 && (
                    <section aria-label="Comparison" className="overflow-x-auto">
                      <h4 className="font-semibold text-sm mb-1">Side by side</h4>
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-navora-muted"><th className="py-1 pr-2">Factor</th>{picked.map((c) => <th key={c.driverId} className="py-1 pr-2">{c.name}</th>)}</tr>
                        </thead>
                        <tbody>
                          {picked[0]!.factors.filter((f) => f.weight > 0).map((f) => {
                            const values = picked.map((c) => c.factors.find((x) => x.key === f.key)!);
                            const top = Math.max(...values.map((v) => v.points));
                            return (
                              <tr key={f.key} className="border-t border-navora-border">
                                <td className="py-1 pr-2">{f.label} <span className="text-navora-muted">(max {f.weight})</span></td>
                                {values.map((v, i) => (
                                  <td key={picked[i]!.driverId} className={clsx('py-1 pr-2', v.points === top && 'font-bold')} title={v.detail}>{v.points}</td>
                                ))}
                              </tr>
                            );
                          })}
                          <tr className="border-t border-navora-border font-semibold">
                            <td className="py-1 pr-2">Total</td>{picked.map((c) => <td key={c.driverId} className="py-1 pr-2">{c.score}</td>)}
                          </tr>
                        </tbody>
                      </table>
                    </section>
                  )}
                </>
              )}
              {data.excluded.length > 0 && (
                <section aria-label="Not considered">
                  <h4 className="font-semibold text-sm mb-1">Not considered, and why</h4>
                  <ul className="text-xs space-y-1">
                    {data.excluded.map((x) => <li key={x.driverId}><span className="font-medium">{x.name}</span>: {x.failed.join('; ') || x.reason}</li>)}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
