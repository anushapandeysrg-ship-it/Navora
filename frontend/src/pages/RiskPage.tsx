import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, Clock, OctagonAlert, RefreshCw, Settings2, ShieldAlert } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../components/ui/Button';
import { CountChart } from '../components/ui/CountChart';
import { DonutChart } from '../components/ui/DonutChart';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { useRole } from '../hooks/useRole';
import { errorMessage } from '../services/errors';
import { dateTime, humanize } from '../services/format';
import { riskApi, type OrderRisk, type RiskLevel } from '../services/risk';
import { colors } from '../styles/tokens';

const LEVELS: RiskLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const RANGE: Record<RiskLevel, string> = { LOW: '0–29', MEDIUM: '30–59', HIGH: '60–79', CRITICAL: '80–100' };
// Level is shown by icon and label as well as color
const LOOK = {
  LOW: { icon: CheckCircle2, style: 'bg-eggshell text-noir', color: colors.iron },
  MEDIUM: { icon: Clock, style: 'bg-gold text-noir', color: colors.gold },
  HIGH: { icon: AlertTriangle, style: 'bg-noir text-white', color: colors.noir },
  CRITICAL: { icon: OctagonAlert, style: 'bg-cherry text-white', color: colors.cherry },
} as const;

export function LevelBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const { icon: Icon, style } = LOOK[level];
  return (
    <span className={clsx('status-badge', style)}>
      <Icon className="w-3 h-3" aria-hidden="true" />
      {humanize(level)}{score === undefined ? '' : ` · ${score}`}
    </span>
  );
}

function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useQuery({ queryKey: ['risk', 'detail', id], queryFn: () => riskApi.detail(id) });
  const risk = detail.data?.current;
  return (
    <Modal title={risk ? `${risk.orderNumber} · risk ${risk.score}/100` : 'Delivery risk'} onClose={onClose}>
      {detail.isPending ? <Skeleton className="h-40" /> : detail.isError ? <ErrorState title="Could not load" onRetry={() => void detail.refetch()} />
        : !risk ? <EmptyState title="This order is closed" message="Risk is only calculated for open orders." />
        : (
          <div className="space-y-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <LevelBadge level={risk.level} score={risk.score} /> {risk.customerName}
              {risk.deadline && <span className="text-navora-muted">due {dateTime(risk.deadline)}</span>}
            </p>
            <section aria-label="Score breakdown">
              <h3 className="font-semibold mb-2">Why this score</h3>
              <ul className="space-y-2">
                {risk.breakdown.map((f) => (
                  <li key={f.key}>
                    <div className="flex justify-between text-xs"><span>{f.label}</span><span className="font-mono">{f.points} / {f.max}</span></div>
                    <div className="h-2 rounded bg-bg-muted overflow-hidden" role="presentation">
                      <div className="h-full bg-cherry" style={{ width: `${Math.min(100, (f.points / f.max) * 100)}%` }} />
                    </div>
                    <p className="text-xs text-navora-muted">{f.detail}</p>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Main reasons">
              <h3 className="font-semibold mb-1">Main reasons</h3>
              <ul className="list-disc pl-5">{risk.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </section>
            <section aria-label="Suggested actions">
              <h3 className="font-semibold mb-1">Suggested actions</h3>
              <ul className="list-disc pl-5">{risk.actions.map((a) => <li key={a}>{a}</li>)}</ul>
            </section>
            {detail.data!.history.length > 1 && (
              <section aria-label="Score history">
                <h3 className="font-semibold mb-1">Score over time</h3>
                <ResponsiveContainer width="100%" height={110}>
                  <LineChart data={detail.data!.history.map((h) => ({ at: new Date(h.assessedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), score: h.score }))}>
                    <XAxis dataKey="at" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} width={28} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke={colors.cherry} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </section>
            )}
            <p className="text-xs text-navora-muted">Rules-based estimate. Live traffic and weather are not included.</p>
          </div>
        )}
    </Modal>
  );
}

function SettingsModal({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ['risk', 'settings'], queryFn: riskApi.settings });
  const [interval, setIntervalMin] = useState<number | null>(null);
  const [level, setLevel] = useState<RiskLevel | null>(null);
  const save = useMutation({
    mutationFn: () => riskApi.saveSettings({ intervalMin: interval ?? undefined, notifyLevel: level ?? undefined }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['risk'] }); onClose(); },
  });
  return (
    <Modal title="Risk monitoring" onClose={onClose}>
      {settings.isPending ? <Skeleton className="h-24" /> : (
        <div className="space-y-3 text-sm">
          <label className="block font-medium">
            Check every (minutes)
            <input type="number" min={1} max={60} className="navora-input mt-1" value={interval ?? settings.data!.intervalMin} onChange={(e) => setIntervalMin(Number(e.target.value))} />
          </label>
          <label className="block font-medium">
            Notify at this level or worse
            <select className="navora-input mt-1" value={level ?? settings.data!.notifyLevel} onChange={(e) => setLevel(e.target.value as RiskLevel)}>
              {(['MEDIUM', 'HIGH', 'CRITICAL'] as RiskLevel[]).map((l) => <option key={l} value={l}>{humanize(l)} ({RANGE[l]})</option>)}
            </select>
          </label>
          <p className="text-xs text-navora-muted">Each order is notified once per level, so alerts do not repeat.</p>
          {save.isError && <p role="alert" className="text-cherry">{errorMessage(save.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="tertiary" onClick={onClose}>Cancel</Button>
            <Button disabled={save.isPending} onClick={() => save.mutate()}>Save</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function RiskPage() {
  const { canManage, canOperate } = useRole();
  const client = useQueryClient();
  const [level, setLevel] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);

  const summary = useQuery({ queryKey: ['risk', 'summary'], queryFn: riskApi.summary, refetchInterval: 30_000 });
  const list = useQuery({
    queryKey: ['risk', 'orders', level, status, search],
    queryFn: () => riskApi.orders({ level: level || undefined, status: status || undefined, search: search || undefined }),
    refetchInterval: 30_000,
  });
  const check = useMutation({ mutationFn: riskApi.refresh, onSuccess: () => client.invalidateQueries() });

  if (summary.isPending || list.isPending) return <Skeleton className="h-64" />;
  if (summary.isError || list.isError) return <ErrorState title="Could not load delivery risk" onRetry={() => { void summary.refetch(); void list.refetch(); }} />;
  const s = summary.data;

  return (
    <div className="space-y-4 animate-fade-in">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-6 h-6 mt-1 text-cherry" aria-hidden="true" />
          <div>
            <h1 className="font-heading text-xl font-bold">Delivery risk</h1>
            <p className="text-sm text-navora-muted">Which open deliveries may miss their deadline, and why.</p>
          </div>
        </div>
        <div className="flex gap-2">
          {canOperate && (
            <Button variant="tertiary" disabled={check.isPending} onClick={() => check.mutate()}>
              <RefreshCw className="w-4 h-4 inline mr-1" aria-hidden="true" />{check.isPending ? 'Checking…' : 'Check now'}
            </Button>
          )}
          {canManage && <Button variant="tertiary" onClick={() => setSettings(true)}><Settings2 className="w-4 h-4 inline mr-1" aria-hidden="true" />Monitoring</Button>}
        </div>
      </header>
      {check.isSuccess && <p className="text-sm">Checked {check.data.assessed} orders. {check.data.notified} new alert(s).</p>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {LEVELS.map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(level === l ? '' : l)}
            className={clsx('navora-card p-4 text-left', level === l && 'ring-2 ring-cherry')}>
            <LevelBadge level={l} />
            <p className="font-heading text-3xl font-bold mt-2">{s.counts[l]}</p>
            <p className="text-xs text-navora-muted">score {RANGE[l]}</p>
          </button>
        ))}
        <div className="navora-card p-4">
          <p className="text-xs text-navora-muted">Average score</p>
          <p className="font-heading text-3xl font-bold mt-2">{s.averageScore}</p>
          <p className="text-xs text-navora-muted">{s.total} open orders</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="navora-card p-4">
          <h2 className="font-heading font-bold mb-2">Open orders by level</h2>
          <DonutChart
            data={LEVELS.map((l) => ({ name: humanize(l), value: s.counts[l], color: LOOK[l].color }))}
            center={String(s.total)} caption="open orders"
          />
        </section>
        <section className="navora-card p-4 lg:col-span-2">
          <h2 className="font-heading font-bold mb-2">Last 7 days</h2>
          <CountChart data={s.trend.map((d) => ({ ...d, day: d.date.slice(5) }))} x="day"
            bars={LEVELS.slice().reverse().map((l) => ({ key: l, name: humanize(l), color: LOOK[l].color }))} />
        </section>
      </div>

      <section className="navora-card">
        <div className="flex flex-wrap gap-2 p-3 border-b border-navora-border">
          <input aria-label="Search" placeholder="Search order or customer" className="navora-input !w-auto flex-1 min-w-40" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label="Level" className="navora-input !w-auto" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">All levels</option>
            {LEVELS.map((l) => <option key={l} value={l}>{humanize(l)}</option>)}
          </select>
          <select aria-label="Status" className="navora-input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELAYED'].map((x) => <option key={x} value={x}>{humanize(x)}</option>)}
          </select>
        </div>
        {list.data.length === 0 ? <EmptyState title="No open orders match" /> : (
          <ul className="divide-y divide-navora-border">
            {list.data.map((r: OrderRisk) => (
              <li key={r.orderId}>
                <button type="button" onClick={() => setOpen(r.orderId)} className="w-full text-left px-4 py-3 hover:bg-bg-base grid grid-cols-1 md:grid-cols-[9rem_1fr_12rem] gap-2 items-center">
                  <span><LevelBadge level={r.level} score={r.score} /></span>
                  <span>
                    <span className="block text-sm font-medium"><span className="font-mono">{r.orderNumber}</span> · {r.customerName}</span>
                    <span className="block text-xs text-navora-muted">{r.reasons[0]}</span>
                  </span>
                  <span className="text-xs text-navora-muted md:text-right">
                    {humanize(r.status)}{r.deadline ? ` · due ${dateTime(r.deadline)}` : ''}<br />{r.driver ?? 'No driver available'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open && <Detail id={open} onClose={() => setOpen(null)} />}
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  );
}
