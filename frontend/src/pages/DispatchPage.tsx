import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { useRole } from '../hooks/useRole';
import { errorMessage } from '../services/errors';
import { fleetApi } from '../services/fleet';
import { humanize } from '../services/format';
import { resourceApi } from '../services/resources';
import type { Order } from '../types';

export function DispatchPage() {
  const { canOperate } = useRole();
  const client = useQueryClient();
  const [orderId, setOrderId] = useState<string | null>(null);

  const orders = useQuery({
    queryKey: ['orders', 'pending'],
    queryFn: () => resourceApi<Order>('orders').list({ status: 'PENDING', sort: 'priority', limit: 50 }),
  });
  const candidates = useQuery({
    queryKey: ['candidates', orderId],
    queryFn: () => fleetApi.candidates(orderId!),
    enabled: !!orderId && canOperate,
  });
  const assign = useMutation({
    mutationFn: (driverId: string) => fleetApi.assign(orderId!, driverId),
    onSuccess: async () => {
      setOrderId(null);
      toast.success('Order dispatched');
      await client.invalidateQueries();
    },
    onError: (err) => {
      toast.error(errorMessage(err));
    },
  });

  if (!canOperate) return <EmptyState title="Dispatch is not available to viewers" />;
  if (orders.isPending) return <Skeleton className="h-64" />;
  if (orders.isError) return <ErrorState title="Could not load orders" onRetry={() => void orders.refetch()} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-fade-in">
      <section className="navora-card overflow-hidden">
        <h2 className="font-heading font-semibold text-base px-4 py-3 border-b border-navora-border">
          Waiting for a driver ({orders.data.total})
        </h2>
        {orders.data.items.length === 0 ? (
          <EmptyState title="Nothing to dispatch" message="New orders appear here." />
        ) : (
          <ul className="divide-y divide-navora-border">
            {orders.data.items.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={orderId === o.id}
                  onClick={() => setOrderId(o.id)}
                  className={clsx('w-full text-left px-4 py-3 hover:bg-bg-base', orderId === o.id && 'bg-blush/10')}
                >
                  <p className="flex justify-between text-sm font-medium">
                    <span>{o.customerName}</span>
                    <span className={clsx('text-xs', o.priority === 'URGENT' && 'text-status-error font-bold')}>{humanize(o.priority)}</span>
                  </p>
                  <p className="text-xs text-navora-muted mt-1">{o.pickupAddress} → {o.deliveryAddress}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="navora-card overflow-hidden self-start">
        <h2 className="font-heading font-semibold text-base px-4 py-3 border-b border-navora-border">Suggested drivers</h2>
        {!orderId ? (
          <EmptyState title="Choose an order" message="Drivers are ranked by distance to pickup and on-time record." />
        ) : candidates.isPending ? (
          <div className="p-4"><Skeleton className="h-24" /></div>
        ) : candidates.isError ? (
          <ErrorState title="Could not load drivers" message={errorMessage(candidates.error)} />
        ) : candidates.data.length === 0 ? (
          <EmptyState title="No eligible driver" message="Drivers must be available, with a vehicle that can carry this load." />
        ) : (
          <ul className="divide-y divide-navora-border">
            {candidates.data.map((c, i) => (
              <li key={c.driverId} className="flex items-center gap-3 px-4 py-3">
                <div className="flex-1">
                  <p className="text-sm font-medium">
                    {c.name} {i === 0 && <span className="status-badge bg-green-50 text-status-success">Best match</span>}
                  </p>
                  <p className="text-xs text-navora-muted mt-1">
                    {c.plateNumber} · {c.distanceKm === null ? 'location unknown' : `${c.distanceKm} km away`} · {c.onTimeRate}% on time · {c.capacityKg} kg
                  </p>
                </div>
                <span className="text-xs text-navora-muted">Score {c.score}</span>
                <Button disabled={assign.isPending} onClick={() => assign.mutate(c.driverId)}>Assign</Button>
              </li>
            ))}
          </ul>
        )}
        <p className="px-4 py-3 text-xs text-navora-muted border-t border-navora-border">
          Follow assigned deliveries on <Link to="/fleet" className="text-rose underline">Live Fleet</Link>.
        </p>
      </section>
    </div>
  );
}
