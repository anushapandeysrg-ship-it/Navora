import { FormEvent, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Bot, Send, Sparkles } from 'lucide-react';
import { useDashboard } from '../hooks/useDashboard';
import { Button } from '../components/ui/Button';
import { inputClass } from '../components/resource/FormModal';
import { useRole } from '../hooks/useRole';
import { ChatTurn, copilotApi, Proposal } from '../services/copilot';
import { errorMessage } from '../services/errors';

interface Message extends ChatTurn {
  proposals?: Proposal[];
  failed?: boolean;
}

const SUGGESTIONS = [
  'Which orders are overdue?',
  'Who should take the most urgent pending order?',
  'Are any live deliveries running late?',
];

export function AICopilotPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const overview = useDashboard();

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages, busy]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    const next: Message[] = [...messages, { role: 'user', text }];
    setMessages(next);
    setDraft('');
    setBusy(true);
    try {
      // Recent turns only, without failures, to keep requests small
      const history = next.filter((m) => !m.failed).slice(-10).map(({ role, text }) => ({ role, text }));
      const reply = await copilotApi.chat(history);
      setMessages([...next, { role: 'model', ...reply }]);
    } catch (err) {
      setMessages([...next, { role: 'model', text: errorMessage(err), failed: true }]);
    } finally {
      setBusy(false);
    }
  };

  const questions = messages.map((m, i) => ({ ...m, i })).filter((m) => m.role === 'user');
  const insights = overview.data
    ? [
        { label: 'Overdue deliveries', value: overview.data.kpis.delayed, ask: 'Which orders are overdue?' },
        { label: 'Pending orders', value: overview.data.kpis.pendingOrders, ask: 'Who should take the most urgent pending order?' },
        { label: 'In progress', value: overview.data.kpis.inProgress, ask: 'Are any live deliveries running late?' },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 lg:grid-rows-1 gap-4 lg:h-full rounded-xl bg-noir p-3 sm:p-4 text-white animate-fade-in">
      <div className="lg:col-span-3 flex flex-col min-h-0">
        <div className="flex items-center gap-3 mb-3">
          <span className="w-10 h-10 flex-shrink-0 rounded-lg bg-cherry flex items-center justify-center">
            <Bot className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-heading font-bold">NAVORA Copilot</h2>
            <p className="text-xs text-white/70">AI-generated from your fleet data and can be wrong. Nothing changes until a manager confirms it.</p>
          </div>
        </div>

        <div className="flex-1 min-h-[18rem] overflow-y-auto rounded-lg bg-iron border border-white/10 p-4 space-y-3" aria-live="polite">
          {messages.length === 0 && (
            <div className="text-center py-10">
              <Sparkles className="w-9 h-9 text-gold mx-auto mb-3" aria-hidden="true" />
              <p className="font-heading font-semibold mb-4">Ask about your operations</p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-white/20 bg-white/5 px-4 py-2 text-sm hover:bg-iron transition-colors">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} id={`turn-${i}`} className={clsx('flex animate-slide-up', m.role === 'user' && 'justify-end')}>
              <div
                role={m.failed ? 'alert' : undefined}
                className={clsx(
                  'max-w-[85%] rounded-lg px-4 py-3 text-sm whitespace-pre-wrap',
                  m.role === 'user' ? 'bg-cherry text-white' : m.failed ? 'bg-bg-surface text-status-error border-l-4 border-cherry' : 'bg-eggshell text-noir border-l-4 border-gold'
                )}
              >
                {m.role === 'model' && !m.failed && <p className="text-[10px] font-bold uppercase text-cherry mb-1">Copilot</p>}
                {m.text}
                {m.proposals?.map((p) => <ProposalCard key={p.orderId} proposal={p} />)}
              </div>
            </div>
          ))}
          {busy && <p className="text-sm text-white/70 animate-pulse">Checking your fleet data…</p>}
          <div ref={end} />
        </div>

        <form
          className="flex gap-2 mt-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void ask(draft);
          }}
        >
          <input
            aria-label="Message"
            className={inputClass}
            placeholder="Ask about orders, drivers or delays"
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" disabled={busy || !draft.trim()}><Send className="w-4 h-4" /> Send</Button>
        </form>
      </div>

      <aside className="space-y-3 min-h-0 overflow-y-auto">
        {insights.map((card) => (
          <button key={card.label} type="button" disabled={busy} onClick={() => void ask(card.ask)} className="w-full text-left rounded-lg bg-iron border border-white/10 p-3 hover:bg-iron transition-colors">
            <p className="font-heading text-2xl font-bold text-gold">{card.value}</p>
            <p className="text-xs text-white/80">{card.label} · ask about this</p>
          </button>
        ))}
        <section className="rounded-lg border border-white/10 p-3">
          <h3 className="font-heading text-sm font-semibold mb-2">This conversation</h3>
          {questions.length === 0 ? (
            <p className="text-xs text-white/60">Your questions appear here. They are not saved after you leave the page.</p>
          ) : (
            <ul className="space-y-1">
              {questions.map((q) => (
                <li key={q.i}>
                  <button type="button" className="text-xs text-left text-white/80 hover:text-white truncate w-full" onClick={() => document.getElementById(`turn-${q.i}`)?.scrollIntoView({ block: 'nearest' })}>
                    {q.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function ProposalCard({ proposal }: { proposal: Proposal }) {
  const { canManage } = useRole();
  const client = useQueryClient();
  const [state, setState] = useState<'open' | 'saving' | 'done' | 'dismissed'>('open');
  const [error, setError] = useState('');

  const confirm = async () => {
    setState('saving');
    setError('');
    try {
      await copilotApi.confirm(proposal.orderId, proposal.driverId);
      setState('done');
      await client.invalidateQueries();
    } catch (err) {
      setError(errorMessage(err));
      setState('open');
    }
  };

  return (
    <div className="mt-3 rounded-lg bg-bg-surface text-ink border border-cherry p-3 whitespace-normal">
      <p className="text-xs font-bold text-cherry">Proposed assignment</p>
      <p className="font-medium">{proposal.orderNumber} ({proposal.customerName}) → {proposal.driverName}</p>
      <p className="text-xs text-navora-muted mt-1">{proposal.reason}</p>
      {error && <p role="alert" className="text-xs text-status-error mt-2">{error}</p>}
      {state === 'done' && <p className="text-xs font-semibold text-status-success mt-2">Assigned. Follow it on Live Fleet.</p>}
      {state === 'dismissed' && <p className="text-xs text-navora-muted mt-2">Dismissed. Nothing changed.</p>}
      {(state === 'open' || state === 'saving') && (
        canManage ? (
          <div className="flex gap-2 mt-2">
            <Button disabled={state === 'saving'} onClick={() => void confirm()}>Confirm</Button>
            <Button variant="tertiary" disabled={state === 'saving'} onClick={() => setState('dismissed')}>Dismiss</Button>
          </div>
        ) : (
          <p className="text-xs text-navora-muted mt-2">A manager must confirm this.</p>
        )
      )}
    </div>
  );
}
