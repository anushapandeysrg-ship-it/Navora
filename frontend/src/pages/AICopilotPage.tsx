import { FormEvent, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Bot, Send } from 'lucide-react';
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

  return (
    <div className="flex flex-col h-full max-w-3xl mx-auto animate-fade-in">
      <p className="text-xs text-navora-muted mb-3">
        Answers are AI-generated from your fleet data and can be wrong. Nothing changes until a manager confirms it.
      </p>

      <div className="navora-card flex-1 min-h-[18rem] overflow-y-auto p-4 space-y-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="text-center py-8">
            <Bot className="w-10 h-10 text-wine mx-auto mb-3" />
            <p className="font-heading font-semibold mb-4">Ask about your operations</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => <Button key={s} variant="secondary" onClick={() => void ask(s)}>{s}</Button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={clsx('flex', m.role === 'user' && 'justify-end')}>
            <div className={clsx(
              'max-w-[85%] rounded-lg px-4 py-3 text-sm whitespace-pre-wrap',
              m.role === 'user' ? 'bg-rose text-white' : m.failed ? 'bg-red-50 text-status-error' : 'bg-wine text-white'
            )}>
              {m.role === 'model' && <p className="text-[10px] font-bold uppercase opacity-70 mb-1">Copilot</p>}
              {m.text}
              {m.proposals?.map((p) => <ProposalCard key={p.orderId} proposal={p} />)}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-navora-muted animate-pulse">Checking your fleet data…</p>}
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
          className={`${inputClass} !bg-bg-surface`}
          placeholder="Ask about orders, drivers or delays"
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button type="submit" disabled={busy || !draft.trim()}><Send className="w-4 h-4" /> Send</Button>
      </form>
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
    <div className="mt-3 rounded-lg bg-bg-surface text-espresso border border-blush p-3 whitespace-normal">
      <p className="text-xs font-bold text-wine">Proposed assignment</p>
      <p className="font-medium">{proposal.orderNumber} ({proposal.customerName}) → {proposal.driverName}</p>
      <p className="text-xs text-navora-muted mt-1">{proposal.reason}</p>
      {error && <p role="alert" className="text-xs text-status-error mt-2">{error}</p>}
      {state === 'done' && <p className="text-xs font-semibold text-status-success mt-2">Assigned. Follow it on Live Fleet.</p>}
      {state === 'dismissed' && <p className="text-xs text-navora-muted mt-2">Dismissed. Nothing changed.</p>}
      {(state === 'open' || state === 'saving') && (
        canManage ? (
          <div className="flex gap-2 mt-2">
            <Button disabled={state === 'saving'} onClick={() => void confirm()}>Confirm</Button>
            <Button variant="secondary" disabled={state === 'saving'} onClick={() => setState('dismissed')}>Dismiss</Button>
          </div>
        ) : (
          <p className="text-xs text-navora-muted mt-2">A manager must confirm this.</p>
        )
      )}
    </div>
  );
}
