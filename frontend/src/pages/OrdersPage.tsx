import { useSearchParams } from 'react-router-dom';
import { ResourcePage } from '../components/resource/ResourcePage';
import { OrderDetails } from '../components/details/OrderDetails';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useRole } from '../hooks/useRole';
import { humanize } from '../services/format';
import type { Order, OrderPriority, OrderStatus } from '../types';

const PRIORITIES: OrderPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
const STATUSES: OrderStatus[] = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELAYED', 'DELIVERED', 'FAILED', 'CANCELLED'];
// Mirrors TRANSITIONS in backend/src/routes/orders.ts. Assigning happens on the Dispatch page.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'DELAYED', 'PENDING', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'DELAYED', 'FAILED'],
  IN_TRANSIT: ['DELIVERED', 'DELAYED', 'FAILED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED'],
  FAILED: ['PENDING'],
  DELIVERED: [],
  CANCELLED: [],
};

/** datetime-local inputs want local time without a zone */
function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function OrdersPage() {
  const { canOperate } = useRole();
  // Set by the search box in the top bar
  const search = useSearchParams()[0].get('search') ?? '';
  return (
    <ResourcePage<Order>
      key={search}
      initialSearch={search}
      resource="orders"
      noun="order"
      canEdit={canOperate}
      isLocked={(o) => NEXT[o.status].length === 0}
      filters={[
        { name: 'status', label: 'All statuses', options: STATUSES },
        { name: 'priority', label: 'All priorities', options: PRIORITIES },
        { name: 'sort', label: 'Newest first', options: ['priority', 'schedule'] },
      ]}
      columns={[
        { header: 'Order', cell: (o) => <span className="font-medium font-mono text-xs">{o.orderNumber}</span> },
        { header: 'Customer', cell: (o) => <><p>{o.customerName}</p><p className="text-xs text-navora-muted">{o.deliveryAddress}</p></> },
        { header: 'Priority', cell: (o) => <span className={o.priority === 'URGENT' ? 'font-bold text-status-error' : ''}>{humanize(o.priority)}</span> },
        { header: 'Due', cell: (o) => (o.scheduledAt ? new Date(o.scheduledAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—') },
        { header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
      ]}
      details={(o) => <OrderDetails id={o.id} />}
      statusOptions={(o) => NEXT[o.status]}
      fields={() => [
        { name: 'customerName', label: 'Customer name' },
        { name: 'customerPhone', label: 'Customer phone', optional: true },
        { name: 'pickupAddress', label: 'Pickup address' },
        { name: 'deliveryAddress', label: 'Delivery address' },
        { name: 'pickupLatitude', label: 'Pickup latitude', type: 'number' },
        { name: 'pickupLongitude', label: 'Pickup longitude', type: 'number' },
        { name: 'deliveryLatitude', label: 'Delivery latitude', type: 'number' },
        { name: 'deliveryLongitude', label: 'Delivery longitude', type: 'number' },
        { name: 'priority', label: 'Priority', options: PRIORITIES.map((p) => ({ value: p, label: humanize(p) })) },
        { name: 'weightKg', label: 'Weight (kg)', type: 'number', optional: true },
        { name: 'packageNotes', label: 'Package description', optional: true },
        { name: 'scheduledAt', label: 'Deliver by', type: 'datetime-local', optional: true },
      ]}
      toForm={(o) => ({
        customerName: o?.customerName ?? '',
        customerPhone: o?.customerPhone ?? '',
        pickupAddress: o?.pickupAddress ?? '',
        deliveryAddress: o?.deliveryAddress ?? '',
        // New orders start at central Bengaluru, where the demo fleet operates
        pickupLatitude: String(o?.pickupLatitude ?? 12.9716),
        pickupLongitude: String(o?.pickupLongitude ?? 77.5946),
        deliveryLatitude: String(o?.deliveryLatitude ?? 12.9816),
        deliveryLongitude: String(o?.deliveryLongitude ?? 77.6046),
        priority: o?.priority ?? 'NORMAL',
        packageNotes: (o as { packageNotes?: string | null } | undefined)?.packageNotes ?? '',
        weightKg: String(o?.weightKg ?? ''),
        scheduledAt: toLocalInput(o?.scheduledAt),
      })}
    />
  );
}
