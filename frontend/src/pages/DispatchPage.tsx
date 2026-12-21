import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { DispatchPanel } from '../components/dispatch/DispatchPanel';
import { ScoringRules } from '../components/dispatch/ScoringRules';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { useRole } from '../hooks/useRole';
import { dateTime, humanize } from '../services/format';
import { resourceApi } from '../services/resources';
import type { Order } from '../types';

const TABS = [
  { status: 'PENDING', label: 'Waiting' },
  { status: 'ASSIGNED', label: 'Assigned (reassign)' },
];

export function DispatchPage() {
  const { canOperate } = useRole();
  const [status, setStatus] = useState('PENDING');
  const [orderId, setOrderId] = useState<string | null>(null);
  const [tab, setTab] = useState<'assign' | 'rules'>('assign');

  const orders = useQuery({
    queryKey: ['orders', 'dispatch', status],
    queryFn: () => resourceApi<Order>('orders').list({ status, sort: 'priority', limit: 50 }),
  });

  if (!canOperate) return <EmptyState title="Dispatch is not available to viewers" />;
  if (orders.isPending) return <Skeleton className="h-64" />;
  if (orders.isError) return <ErrorState title="Could not load orders" onRetry={() => void orders.refetch()} />;

  const tabs = (
    <div className="flex gap-2 lg:col-span-5" role="tablist" aria-label="Dispatch sections">
      <Button role="tab" aria-selected={tab === 'assign'} variant={tab === 'assign' ? 'primary' : 'tertiary'} onClick={() => setTab('assign')}>Assign orders</Button>
      <Button role="tab" aria-selected={tab === 'rules'} variant={tab === 'rules' ? 'primary' : 'tertiary'} onClick={() => setTab('rules')}>Scoring rules and fairness</Button>
    </div>
  );
  if (tab === 'rules') return <div className="space-y-4">{tabs}<ScoringRules /></div>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 animate-fade-in content-start">
      {tabs}
      <section className="navora-card overflow-hidden lg:col-span-2 self-start">
        <div className="flex gap-2 p-3 border-b border-navora-border">
          {TABS.map((t) => (
            <Button
              key={t.status}
              variant={status === t.status ? 'primary' : 'tertiary'}
              onClick={() => {
                setStatus(t.status);
                setOrderId(null);
              }}
            >
              {t.label}
            </Button>
          ))}
        </div>
        {orders.data.items.length === 0 ? (
          <EmptyState title="No orders here" />
        ) : (
          <ul className="divide-y divide-navora-border">
            {orders.data.items.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={orderId === o.id}
                  onClick={() => setOrderId(o.id)}
                  className={clsx('w-full text-left px-4 py-3 hover:bg-bg-base', orderId === o.id && 'bg-cherry/10 shadow-[inset_4px_0_0_theme(colors.cherry)]')}
                >
                  <p className="flex justify-between text-sm font-medium">
                    <span>{o.customerName}</span>
                    <span className={clsx('text-xs', o.priority === 'URGENT' && 'status-badge bg-gold text-noir font-bold')}>{humanize(o.priority)}</span>
                  </p>
                  <p className="text-xs text-navora-muted mt-1">{o.pickupAddress} → {o.deliveryAddress}</p>
                  <p className="text-xs mt-1">
                    <span className="font-mono">{o.orderNumber}</span>
                    {o.weightKg ? ` · ${o.weightKg} kg` : ''}
                    {o.scheduledAt && (
                      <span className={clsx(Date.parse(o.scheduledAt) < Date.now() && 'rounded bg-gold px-1 font-semibold text-noir')}> · due {dateTime(o.scheduledAt)}</span>
                    )}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="px-4 py-3 text-xs text-navora-muted border-t border-navora-border">
          Follow assigned deliveries on <Link to="/fleet" className="text-cherry underline">Live Fleet</Link>.
        </p>
      </section>

      <div className="lg:col-span-3">
        {orderId ? (
          <DispatchPanel key={orderId} orderId={orderId} onDone={() => setOrderId(null)} />
        ) : (
          <div className="navora-card">
            <EmptyState title="Choose an order" message="You will see a recommendation, route options and past assignments." />
          </div>
        )}
      </div>
    </div>
  );
}
