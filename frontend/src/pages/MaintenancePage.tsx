// Service due dates for the fleet, built from the vehicle records.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { VehicleDetails } from '../components/details/VehicleDetails';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { day } from '../services/format';
import { resourceApi } from '../services/resources';
import type { Vehicle } from '../types';

type Row = Vehicle & { maintenanceDueAt: string | null };

function due(date: string | null) {
  if (!date) return { label: 'Not scheduled', style: 'bg-bg-muted text-navora-muted' };
  const days = Math.ceil((Date.parse(date) - Date.now()) / 86_400_000);
  if (days < 0) return { label: 'Overdue', style: 'bg-status-error/10 text-status-error' };
  if (days <= 7) return { label: 'Due this week', style: 'bg-gold text-noir' };
  return { label: 'Scheduled', style: 'bg-iron/15 text-cherry' };
}

export function MaintenancePage() {
  const [viewing, setViewing] = useState<string | null>(null);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['vehicles', 'maintenance'],
    queryFn: () => resourceApi<Row>('vehicles').list({ limit: 100 }),
  });

  if (isPending) return <Skeleton className="h-64" />;
  if (isError) return <ErrorState title="Could not load vehicles" onRetry={() => void refetch()} />;

  const rows = [...data.items].sort((a, b) => (a.maintenanceDueAt ?? '9999').localeCompare(b.maintenanceDueAt ?? '9999'));

  return (
    <div className="space-y-4">
      <p className="text-xs text-navora-muted">Soonest due first. Open a vehicle to see its service history or record work.</p>
      <div className="navora-card overflow-x-auto">
        {rows.length === 0 ? (
          <EmptyState title="No vehicles yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>{['Vehicle', 'Status', 'Next service', 'Due', ''].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-navora-border">
              {rows.map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-medium">{v.plateNumber}</p>
                    <p className="text-xs text-navora-muted">{v.make} {v.model}</p>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={v.status === 'ASSIGNED' ? 'ACTIVE' : v.status} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">{day(v.maintenanceDueAt)}</td>
                  <td className="px-4 py-3"><span className={clsx('status-badge', due(v.maintenanceDueAt).style)}>{due(v.maintenanceDueAt).label}</span></td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" className="!py-1" onClick={() => setViewing(v.id)}>View</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {viewing && (
        <Modal title="Vehicle details" onClose={() => setViewing(null)}>
          <VehicleDetails id={viewing} />
        </Modal>
      )}
    </div>
  );
}
