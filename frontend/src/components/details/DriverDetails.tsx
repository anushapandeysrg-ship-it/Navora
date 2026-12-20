import { dateTime, humanize } from '../../services/format';
import type { Driver } from '../../types';
import { Detail, Facts, Section } from './Detail';

type Full = Driver & {
  licenseNumber: string;
  isActive: boolean;
  vehicle: { plateNumber: string; currentLatitude: number | null; currentLongitude: number | null } | null;
  dispatches: { id: string; status: string; assignedAt: string; order: { orderNumber: string; customerName: string; status: string } }[];
};

export function DriverDetails({ id }: { id: string }) {
  return (
    <Detail<Full> path={`/drivers/${id}`}>
      {(d) => {
        const current = d.dispatches.filter((x) => x.status === 'ACTIVE');
        const past = d.dispatches.filter((x) => x.status !== 'ACTIVE');
        const list = (items: Full['dispatches']) => (
          <ul className="divide-y divide-navora-border">
            {items.map((x) => (
              <li key={x.id} className="py-2">
                <p className="font-medium">{x.order.orderNumber} · {x.order.customerName}</p>
                <p className="text-xs text-navora-muted">{dateTime(x.assignedAt)} · {humanize(x.order.status)}</p>
              </li>
            ))}
          </ul>
        );
        return (
          <>
            <Facts rows={[
              ['Driver ID', d.id.slice(0, 8).toUpperCase()],
              ['Name', `${d.firstName} ${d.lastName}`],
              ['Phone', d.phone],
              ['Email', d.email],
              ['Licence', d.licenseNumber],
              ['Availability', d.isActive ? humanize(d.status) : 'Deactivated'],
              ['Vehicle', d.vehicle?.plateNumber],
              ['Current location', d.vehicle?.currentLatitude != null
                ? `${d.vehicle.currentLatitude.toFixed(4)}, ${d.vehicle.currentLongitude?.toFixed(4)} (simulated)`
                : null],
              ['Completed deliveries', d.totalDeliveries],
              ['On time', d.totalDeliveries ? `${Math.round((d.onTimeDeliveries / d.totalDeliveries) * 100)}%` : null],
              ['Rating', d.rating.toFixed(1)],
            ]} />
            <Section title="Assigned orders" empty={current.length === 0}>{list(current)}</Section>
            <Section title="Delivery history" empty={past.length === 0}>{list(past)}</Section>
          </>
        );
      }}
    </Detail>
  );
}
