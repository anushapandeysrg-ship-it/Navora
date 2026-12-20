import { useQuery } from '@tanstack/react-query';
import { ResourcePage } from '../components/resource/ResourcePage';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useRole } from '../hooks/useRole';
import { resourceApi } from '../services/resources';
import { humanize } from '../services/format';
import type { Driver, Vehicle, VehicleStatus, VehicleType } from '../types';

type Row = Omit<Vehicle, 'driver'> & { driverId: string | null; driver: { firstName: string; lastName: string } | null };
type DriverRow = Driver & { vehicle: { plateNumber: string } | null };

const TYPES: VehicleType[] = ['MOTORCYCLE', 'CAR', 'VAN', 'TRUCK', 'CARGO_TRUCK'];
const STATUSES: VehicleStatus[] = ['ACTIVE', 'ASSIGNED', 'IN_MAINTENANCE', 'RETIRED'];

export function VehiclesPage() {
  const { canManage } = useRole();
  const drivers = useQuery({
    queryKey: ['drivers', 'options'],
    queryFn: () => resourceApi<DriverRow>('drivers').list({ limit: 100 }),
  });

  return (
    <ResourcePage<Row>
      resource="vehicles"
      noun="vehicle"
      canEdit={canManage}
      isLocked={(v) => v.status === 'RETIRED'}
      filters={[{ name: 'status', label: 'All statuses', options: STATUSES }]}
      columns={[
        { header: 'Plate', cell: (v) => <span className="font-medium font-mono text-xs">{v.plateNumber}</span> },
        { header: 'Vehicle', cell: (v) => <><p>{v.make} {v.model}</p><p className="text-xs text-navora-muted">{humanize(v.type)} · {v.year}</p></> },
        { header: 'Capacity', cell: (v) => `${v.capacityKg} kg` },
        { header: 'Driver', cell: (v) => (v.driver ? `${v.driver.firstName} ${v.driver.lastName}` : '—') },
        { header: 'Status', cell: (v) => <StatusBadge status={v.status} /> },
      ]}
      fields={(v) => [
        { name: 'plateNumber', label: 'Plate number' },
        { name: 'make', label: 'Make' },
        { name: 'model', label: 'Model' },
        { name: 'year', label: 'Year', type: 'number' },
        { name: 'type', label: 'Type', options: TYPES.map((t) => ({ value: t, label: humanize(t) })) },
        { name: 'capacityKg', label: 'Capacity (kg)', type: 'number' },
        {
          name: 'status', label: 'Condition',
          options: [{ value: 'ACTIVE', label: 'In service' }, { value: 'IN_MAINTENANCE', label: 'In maintenance' }],
        },
        {
          name: 'driverId', label: 'Assigned driver', optional: true,
          options: [
            { value: '', label: 'No driver' },
            ...(drivers.data?.items ?? [])
              .filter((d) => !d.vehicle || d.id === v?.driverId)
              .map((d) => ({ value: d.id, label: `${d.firstName} ${d.lastName}` })),
          ],
        },
      ]}
      toForm={(v) => ({
        plateNumber: v?.plateNumber ?? '',
        make: v?.make ?? '',
        model: v?.model ?? '',
        year: String(v?.year ?? new Date().getFullYear()),
        type: v?.type ?? 'VAN',
        capacityKg: String(v?.capacityKg ?? ''),
        status: v?.status === 'IN_MAINTENANCE' ? 'IN_MAINTENANCE' : 'ACTIVE',
        driverId: v?.driverId ?? '',
      })}
      remove={{ label: 'Retire', confirm: (v) => `Retire ${v.plateNumber}?` }}
    />
  );
}
