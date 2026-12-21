import { dateTime, humanize } from '../../services/format';
import type { Order, OrderStatus } from '../../types';
import { Detail, Facts, Section } from './Detail';

type Full = Order & {
  packageNotes: string | null;
  createdAt: string;
  statusHistory: { id: string; status: OrderStatus; changedBy: string | null; note: string | null; createdAt: string }[];
  dispatch: {
    status: string;
    driver: { firstName: string; lastName: string; phone: string };
    vehicle: { plateNumber: string; make: string; model: string };
  } | null;
};

export function OrderDetails({ id }: { id: string }) {
  return (
    <Detail<Full> path={`/orders/${id}`}>
      {(o) => {
        const assigned = o.dispatch && o.dispatch.status !== 'CANCELLED' ? o.dispatch : null;
        return (
          <>
            <Facts rows={[
              ['Order ID', o.orderNumber],
              ['Status', humanize(o.status)],
              ['Customer', o.customerName],
              ['Contact', o.customerPhone],
              ['Pickup', `${o.pickupAddress} (${o.pickupLatitude}, ${o.pickupLongitude})`],
              ['Delivery', `${o.deliveryAddress} (${o.deliveryLatitude}, ${o.deliveryLongitude})`],
              ['Priority', humanize(o.priority)],
              ['Weight', o.weightKg ? `${o.weightKg} kg` : null],
              ['Package', o.packageNotes],
              ['Created', dateTime(o.createdAt)],
              ['Expected delivery', dateTime(o.scheduledAt)],
              ['Delivered', dateTime(o.deliveredAt)],
              ['Driver', assigned && `${assigned.driver.firstName} ${assigned.driver.lastName}`],
              ['Vehicle', assigned && `${assigned.vehicle.plateNumber} · ${assigned.vehicle.make} ${assigned.vehicle.model}`],
            ]} />
            <Section title="Status history" empty={o.statusHistory.length === 0}>
              <ol className="border-l-2 border-cherry pl-3 space-y-2">
                {o.statusHistory.map((h) => (
                  <li key={h.id}>
                    <p className="font-medium">{humanize(h.status)}</p>
                    <p className="text-xs text-navora-muted">
                      {dateTime(h.createdAt)} · {h.changedBy ?? 'System'}{h.note ? ` · ${h.note}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
          </>
        );
      }}
    </Detail>
  );
}
