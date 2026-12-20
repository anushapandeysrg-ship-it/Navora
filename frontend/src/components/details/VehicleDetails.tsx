import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRole } from '../../hooks/useRole';
import { day, humanize } from '../../services/format';
import { recordApi } from '../../services/resources';
import type { Vehicle } from '../../types';
import { FormModal } from '../resource/FormModal';
import { Button } from '../ui/Button';
import { Detail, Facts, Section } from './Detail';

type Full = Omit<Vehicle, 'driver'> & {
  isActive: boolean;
  fuelType: string | null;
  maintenanceDueAt: string | null;
  driver: { firstName: string; lastName: string; phone: string } | null;
  maintenance: { id: string; description: string; cost: number | null; performedAt: string }[];
  utilization: { trips: number; distanceKm: number; activeDays: number };
};

export function VehicleDetails({ id }: { id: string }) {
  const { canManage } = useRole();
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);

  return (
    <Detail<Full> path={`/vehicles/${id}`}>
      {(v) => (
        <>
          <Facts rows={[
            ['Vehicle ID', v.id.slice(0, 8).toUpperCase()],
            ['Registration', v.plateNumber],
            ['Type', humanize(v.type)],
            ['Capacity', `${v.capacityKg} kg`],
            ['Fuel', v.fuelType],
            ['Driver', v.driver && `${v.driver.firstName} ${v.driver.lastName}`],
            ['Current location', v.currentLatitude != null
              ? `${v.currentLatitude.toFixed(4)}, ${v.currentLongitude?.toFixed(4)} (simulated)`
              : null],
            ['Maintenance due', day(v.maintenanceDueAt)],
          ]} />
          <Section title="Utilization, last 30 days">
            <Facts rows={[
              ['Completed trips', String(v.utilization.trips)],
              ['Distance', `${v.utilization.distanceKm} km`],
              ['Days in use', `${v.utilization.activeDays} of 30`],
            ]} />
          </Section>
          <Section title="Service history" empty={v.maintenance.length === 0}>
            <ul className="divide-y divide-navora-border">
              {v.maintenance.map((m) => (
                <li key={m.id} className="py-2 flex justify-between gap-3">
                  <span>{m.description}<span className="block text-xs text-navora-muted">{day(m.performedAt)}</span></span>
                  {m.cost != null && <span>₹{m.cost.toLocaleString('en-IN')}</span>}
                </li>
              ))}
            </ul>
          </Section>
          {canManage && v.isActive && <Button onClick={() => setAdding(true)}>Record maintenance</Button>}
          {adding && (
            <FormModal
              title="Record maintenance"
              fields={[
                { name: 'description', label: 'Work done' },
                { name: 'performedAt', label: 'Date', type: 'date' },
                { name: 'cost', label: 'Cost (₹)', type: 'number', optional: true },
                { name: 'nextDueAt', label: 'Next service due', type: 'date', optional: true },
              ]}
              initial={{ performedAt: new Date().toISOString().slice(0, 10) }}
              onClose={() => setAdding(false)}
              onSubmit={async (values) => {
                await recordApi.post(`/vehicles/${id}/maintenance`, values);
                await client.invalidateQueries();
              }}
            />
          )}
        </>
      )}
    </Detail>
  );
}
