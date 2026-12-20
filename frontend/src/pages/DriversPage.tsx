import { ResourcePage } from '../components/resource/ResourcePage';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useRole } from '../hooks/useRole';
import type { Driver, DriverStatus } from '../types';

type Row = Driver & { licenseNumber: string; vehicle: { plateNumber: string } | null };

const STATUSES: DriverStatus[] = ['AVAILABLE', 'ON_DELIVERY', 'OFF_DUTY', 'SUSPENDED'];
const names = ['firstName', 'lastName', 'email', 'phone', 'licenseNumber'] as const;
const labels = ['First name', 'Last name', 'Email', 'Phone', 'License number'];

export function DriversPage() {
  const { canManage, canOperate } = useRole();
  return (
    <ResourcePage<Row>
      resource="drivers"
      noun="driver"
      canEdit={canOperate}
      canCreate={canManage}
      // Dispatchers may change status but not profiles
      isLocked={() => !canManage}
      filters={[{ name: 'status', label: 'All statuses', options: STATUSES }]}
      columns={[
        { header: 'Driver', cell: (d) => <><p className="font-medium">{d.firstName} {d.lastName}</p><p className="text-xs text-navora-muted">{d.email}</p></> },
        { header: 'Phone', cell: (d) => d.phone },
        { header: 'Vehicle', cell: (d) => d.vehicle?.plateNumber ?? '—' },
        { header: 'Deliveries', cell: (d) => d.totalDeliveries },
        { header: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
      ]}
      statusOptions={(d) => STATUSES.filter((s) => s !== d.status)}
      fields={() => names.map((name, i) => ({ name, label: labels[i] as string, type: name === 'email' ? 'email' : 'text' }))}
      toForm={(d) => Object.fromEntries(names.map((n) => [n, d?.[n] ?? '']))}
      remove={{ label: 'Deactivate', confirm: (d) => `Deactivate ${d.firstName} ${d.lastName}? Their vehicle will be released.` }}
    />
  );
}
