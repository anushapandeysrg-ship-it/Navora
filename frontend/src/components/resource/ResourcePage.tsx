import { ReactNode, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { recordApi, resourceApi, Params, Payload } from '../../services/resources';
import { errorMessage } from '../../services/errors';
import { humanize } from '../../services/format';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { Field, FormModal, inputClass } from './FormModal';

export interface Filter {
  name: string;
  label: string;
  options: string[];
  /** Display names that differ from the stored value */
  labels?: Record<string, string>;
}

interface Props<T> {
  resource: 'drivers' | 'vehicles' | 'orders';
  noun: string;
  columns: { header: string; cell: (item: T) => ReactNode }[];
  filters: Filter[];
  fields: (item?: T) => Field[];
  toForm: (item?: T) => Record<string, string>;
  /** Shows the actions column */
  canEdit: boolean;
  /** Defaults to canEdit */
  canCreate?: boolean;
  statusOptions?: (item: T) => string[];
  /** Locked rows cannot be edited or removed */
  isLocked?: (item: T) => boolean;
  remove?: { label: string; confirm: (item: T) => string };
  /** Read-only view of one record, shown to every role */
  details?: (item: T) => ReactNode;
  /** Rows that can be reactivated */
  canRestore?: (item: T) => boolean;
  initialSearch?: string;
}

export function ResourcePage<T extends { id: string }>(props: Props<T>) {
  const { resource, noun, columns, filters, canEdit } = props;
  const api = resourceApi<T>(resource);
  const client = useQueryClient();
  const [params, setParams] = useState<Params>({ page: 1, search: props.initialSearch || undefined });
  const [editing, setEditing] = useState<T | 'new' | null>(null);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [resource, params],
    queryFn: () => api.list(params),
    placeholderData: keepPreviousData,
  });

  // A change to one resource can affect the others and the dashboard
  const refresh = () => client.invalidateQueries();
  const action = useMutation({
    mutationFn: (run: () => Promise<void>) => run(),
    onSuccess: refresh,
    onError: (err) => {
      toast.error(errorMessage(err));
    },
  });

  const setFilter = (name: string, value: string) =>
    setParams((p) => ({ ...p, page: 1, [name]: value || undefined }));
  const item = editing === 'new' ? undefined : editing ?? undefined;
  const current = Number(params.page);
  const [viewing, setViewing] = useState<T | null>(null);
  const hasActions = canEdit || !!props.details;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="navora-card flex flex-wrap items-center gap-3 p-3">
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-navora-muted" />
          <input
            type="search"
            aria-label={`Search ${resource}`}
            placeholder={`Search ${resource}`}
            defaultValue={props.initialSearch}
            className={`${inputClass} !pl-9`}
            onChange={(e) => setFilter('search', e.target.value)}
          />
        </div>
        {filters.map((f) => (
          <select key={f.name} aria-label={f.label} className={`${inputClass} !w-auto`} onChange={(e) => setFilter(f.name, e.target.value)}>
            <option value="">{f.label}</option>
            {f.options.map((o) => <option key={o} value={o}>{f.labels?.[o] ?? humanize(o)}</option>)}
          </select>
        ))}
        {(props.canCreate ?? canEdit) && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="w-4 h-4" /> Add {noun}
          </Button>
        )}
      </div>

      <div className="navora-card overflow-hidden">
        {isPending ? (
          <div className="p-4 space-y-3" aria-label={`Loading ${resource}`}>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}
          </div>
        ) : isError ? (
          <ErrorState title={`Could not load ${resource}`} onRetry={() => void refetch()} />
        ) : data.items.length === 0 ? (
          <EmptyState title={`No ${resource} found`} message="Try a different search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-bg-base text-left text-xs uppercase tracking-wider text-navora-muted">
                  {columns.map((c) => <th key={c.header} className="px-4 py-3 font-semibold">{c.header}</th>)}
                  {hasActions && <th className="px-4 py-3 font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-navora-border">
                {data.items.map((row) => {
                  const options = canEdit ? (props.statusOptions?.(row) ?? []) : [];
                  const locked = !canEdit || (props.isLocked?.(row) ?? false);
                  return (
                    <tr key={row.id}>
                      {columns.map((c) => <td key={c.header} className="px-4 py-3 align-middle">{c.cell(row)}</td>)}
                      {hasActions && (
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3 whitespace-nowrap">
                            {props.details && (
                              <button type="button" className="text-xs font-semibold text-cherry hover:underline" onClick={() => setViewing(row)}>
                                View
                              </button>
                            )}
                            {canEdit && props.canRestore?.(row) && (
                              <button
                                type="button"
                                className="text-xs text-status-success hover:underline"
                                onClick={() => action.mutate(() => recordApi.post(`/${resource}/${row.id}/activate`))}
                              >
                                Reactivate
                              </button>
                            )}
                            {options.length > 0 && (
                              <select
                                aria-label="Change status"
                                className={`${inputClass} !w-auto !py-1 !text-xs`}
                                value=""
                                disabled={action.isPending}
                                onChange={(e) => {
                                  const status = e.target.value;
                                  action.mutate(() => api.setStatus(row.id, status));
                                }}
                              >
                                <option value="" disabled>Set status</option>
                                {options.map((o) => <option key={o} value={o}>{humanize(o)}</option>)}
                              </select>
                            )}
                            {!locked && (
                              <button type="button" className="text-xs text-cherry hover:underline" onClick={() => setEditing(row)}>
                                Edit
                              </button>
                            )}
                            {props.remove && !locked && (
                              <button
                                type="button"
                                className="text-xs text-status-error hover:underline"
                                onClick={() => {
                                  if (window.confirm(props.remove!.confirm(row))) action.mutate(() => api.remove(row.id));
                                }}
                              >
                                {props.remove.label}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && (
        <div className="flex items-center justify-between text-xs text-navora-muted">
          <span>{data.total} total · page {data.page} of {data.totalPages}</span>
          <div className="flex gap-2">
            <Button variant="tertiary" disabled={current <= 1} onClick={() => setParams((p) => ({ ...p, page: current - 1 }))}>Previous</Button>
            <Button variant="tertiary" disabled={current >= data.totalPages} onClick={() => setParams((p) => ({ ...p, page: current + 1 }))}>Next</Button>
          </div>
        </div>
      )}

      {viewing && props.details && (
        <Modal title={`${humanize(noun.toUpperCase())} details`} onClose={() => setViewing(null)}>
          {props.details(viewing)}
        </Modal>
      )}

      {editing && (
        <FormModal
          title={item ? `Edit ${noun}` : `Add ${noun}`}
          fields={props.fields(item)}
          initial={props.toForm(item)}
          onClose={() => setEditing(null)}
          onSubmit={async (values: Payload) => {
            await api.save(values, item?.id);
            await refresh();
            toast.success('Saved');
          }}
        />
      )}
    </div>
  );
}
