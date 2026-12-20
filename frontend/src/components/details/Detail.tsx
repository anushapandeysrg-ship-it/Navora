import { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { recordApi } from '../../services/resources';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';

/** Loads one record and renders it, with loading and error states. */
export function Detail<T>({ path, children }: { path: string; children: (record: T) => ReactNode }) {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: [path], queryFn: () => recordApi.get<T>(path) });
  if (isPending) return <Skeleton className="h-40" />;
  if (isError) return <ErrorState title="Could not load the details" onRetry={() => void refetch()} />;
  return <div className="space-y-4 text-sm">{children(data)}</div>;
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-navora-muted">{label}</dt>
          <dd className="font-medium break-words">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({ title, empty, children }: { title: string; empty?: boolean; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-heading font-semibold mb-2">{title}</h3>
      {empty ? <p className="text-xs text-navora-muted">Nothing recorded yet.</p> : children}
    </section>
  );
}
