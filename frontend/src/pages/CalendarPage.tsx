import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrderDetails } from '../components/details/OrderDetails';
import { VehicleDetails } from '../components/details/VehicleDetails';
import { Field, FormModal } from '../components/resource/FormModal';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { useRole } from '../hooks/useRole';
import { addDays, calendarApi, CATEGORIES, Category, Entry, sameDay, step, View, visibleDays } from '../services/calendar';
import { errorMessage } from '../services/errors';
import { dateTime } from '../services/format';
import { resourceApi } from '../services/resources';

const VIEWS: View[] = ['month', 'week', 'day'];
const ALL = Object.keys(CATEGORIES) as Category[];
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function toLocalInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function CalendarPage() {
  const { canOperate } = useRole();
  const client = useQueryClient();
  const [view, setView] = useState<View>('month');
  const [anchor, setAnchor] = useState(() => new Date());
  const [hidden, setHidden] = useState<Category[]>([]);
  const [open, setOpen] = useState<Entry | null>(null);
  const [editing, setEditing] = useState<Entry | { startAt: string } | null>(null);

  const days = visibleDays(view, anchor);
  const from = days[0]!;
  const to = addDays(days[days.length - 1]!, 1);
  const events = useQuery({ queryKey: ['calendar', from.toISOString(), to.toISOString()], queryFn: () => calendarApi.list(from, to) });
  // Independent of the month being viewed
  const today = addDays(new Date(), 0);
  const upcoming = useQuery({ queryKey: ['calendar', 'upcoming', today.toDateString()], queryFn: () => calendarApi.list(today, addDays(today, 14)) });
  const drivers = useQuery({ queryKey: ['drivers', 'options'], queryFn: () => resourceApi<{ id: string; firstName: string; lastName: string }>('drivers').list({ limit: 100 }) });
  const vehicles = useQuery({ queryKey: ['vehicles', 'options'], queryFn: () => resourceApi<{ id: string; plateNumber: string }>('vehicles').list({ limit: 100 }) });

  const shown = (list?: Entry[]) => (list ?? []).filter((e) => !hidden.includes(e.category));
  const onDay = (d: Date) => shown(events.data).filter((e) => sameDay(new Date(e.startAt), d));
  const addAt = (d: Date) => setEditing({ startAt: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).toISOString() });

  const title =
    view === 'month' ? anchor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : view === 'day' ? anchor.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
    : `${from.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} to ${days[6]!.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;

  const chip = (e: Entry) => (
    <button
      key={e.id}
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        setOpen(e);
      }}
      title={e.title}
      className={clsx('block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px]', CATEGORIES[e.category].chip)}
    >
      {time(e.startAt)} {e.title}
    </button>
  );

  const fields: Field[] = [
    { name: 'title', label: 'Title' },
    { name: 'category', label: 'Category', options: ALL.map((c) => ({ value: c, label: CATEGORIES[c].label })) },
    { name: 'startAt', label: 'Starts', type: 'datetime-local' },
    { name: 'endAt', label: 'Ends', type: 'datetime-local', optional: true },
    { name: 'driverId', label: 'Driver', optional: true, options: [{ value: '', label: 'None' }, ...(drivers.data?.items ?? []).map((d) => ({ value: d.id, label: `${d.firstName} ${d.lastName}` }))] },
    { name: 'vehicleId', label: 'Vehicle', optional: true, options: [{ value: '', label: 'None' }, ...(vehicles.data?.items ?? []).map((v) => ({ value: v.id, label: v.plateNumber }))] },
    { name: 'notes', label: 'Notes', optional: true },
  ];
  const existing = editing && 'id' in editing ? editing : null;
  const linked = (e: Entry) =>
    [
      drivers.data?.items.find((d) => d.id === e.driverId)?.firstName,
      vehicles.data?.items.find((v) => v.id === e.vehicleId)?.plateNumber,
    ].filter(Boolean).join(' · ');

  return (
    <div className="space-y-3 animate-fade-in">
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-noir text-white p-3">
        <Button variant="tertiary" aria-label="Previous" onClick={() => setAnchor(step(view, anchor, -1))}><ChevronLeft className="w-4 h-4" /></Button>
        <Button variant="tertiary" onClick={() => setAnchor(new Date())}>Today</Button>
        <Button variant="tertiary" aria-label="Next" onClick={() => setAnchor(step(view, anchor, 1))}><ChevronRight className="w-4 h-4" /></Button>
        <h2 className="font-heading font-bold text-lg flex-1">{title}</h2>
        {VIEWS.map((v) => (
          <Button key={v} variant={view === v ? 'primary' : 'tertiary'} aria-pressed={view === v} onClick={() => setView(v)}>
            {v[0]!.toUpperCase() + v.slice(1)}
          </Button>
        ))}
        {canOperate && <Button onClick={() => addAt(anchor)}><Plus className="w-4 h-4" /> Add event</Button>}
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Categories">
        {ALL.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={!hidden.includes(c)}
            onClick={() => setHidden((h) => (h.includes(c) ? h.filter((x) => x !== c) : [...h, c]))}
            className={clsx('flex items-center gap-1.5 text-xs px-2 py-1 rounded-full border border-navora-border bg-bg-surface', hidden.includes(c) && 'opacity-40 line-through')}
          >
            <span className={clsx('w-2.5 h-2.5 rounded-full', CATEGORIES[c].dot)} />
            {CATEGORIES[c].label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        <section className="xl:col-span-3 navora-card overflow-x-auto">
          {events.isPending ? (
            <Skeleton className="h-96" />
          ) : events.isError ? (
            <ErrorState title="Could not load the calendar" onRetry={() => void events.refetch()} />
          ) : view === 'day' ? (
            <div className="p-4 space-y-2">
              {onDay(anchor).length === 0 ? <EmptyState title="Nothing scheduled" /> : onDay(anchor).map(chip)}
            </div>
          ) : (
            <div className="grid grid-cols-7 min-w-[40rem]">
              {days.slice(0, 7).map((d) => (
                <p key={d.getDay()} className="bg-iron text-xs font-semibold text-eggshell px-2 py-2">
                  {d.toLocaleDateString('en-IN', { weekday: 'short' })}
                </p>
              ))}
              {days.map((d) => {
                const list = onDay(d);
                const limit = view === 'month' ? 3 : list.length;
                return (
                  <div
                    key={d.toISOString()}
                    className={clsx('border-t border-r border-navora-border p-1 space-y-1', view === 'month' ? 'min-h-[6rem]' : 'min-h-[18rem]',
                      view === 'month' && d.getMonth() !== anchor.getMonth() && 'opacity-40')}
                  >
                    <button
                      type="button"
                      aria-label={`Open ${d.toDateString()}`}
                      onClick={() => {
                        setAnchor(d);
                        setView('day');
                      }}
                      className={clsx('text-xs w-6 h-6 rounded-full', sameDay(d, today) ? 'bg-cherry text-white font-bold' : 'hover:bg-bg-muted')}
                    >
                      {d.getDate()}
                    </button>
                    {list.slice(0, limit).map(chip)}
                    {list.length > limit && <p className="text-[11px] text-navora-muted">+{list.length - limit} more</p>}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <aside className="navora-card p-4 self-start">
          <h3 className="font-heading font-semibold mb-2">Upcoming (14 days)</h3>
          <ul className="space-y-2">
            {shown(upcoming.data).filter((e) => Date.parse(e.startAt) >= Date.now()).slice(0, 8).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setOpen(e)} className="flex gap-2 text-left w-full">
                  <span className={clsx('w-2 h-2 rounded-full mt-1.5 flex-shrink-0', CATEGORIES[e.category].dot)} />
                  <span>
                    <span className="block text-xs font-medium">{e.title}</span>
                    <span className="block text-[11px] text-navora-muted">{dateTime(e.startAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {upcoming.data && shown(upcoming.data).every((e) => Date.parse(e.startAt) < Date.now()) && (
            <p className="text-xs text-navora-muted">Nothing coming up.</p>
          )}
        </aside>
      </div>

      {open && (
        <Modal title={open.title} onClose={() => setOpen(null)}>
          <p className="text-sm">{CATEGORIES[open.category].label} · {dateTime(open.startAt)}{open.endAt ? ` to ${dateTime(open.endAt)}` : ''}</p>
          {linked(open) && <p className="text-sm mt-1">{linked(open)}</p>}
          {open.notes && <p className="text-sm text-navora-muted mt-1">{open.notes}</p>}
          {open.source ? (
            <div className="mt-4">
              <p className="text-xs text-navora-muted mb-3">Added automatically from this record. Change it there.</p>
              {open.source.kind === 'order' ? <OrderDetails id={open.source.id} /> : <VehicleDetails id={open.source.id} />}
            </div>
          ) : (
            canOperate && (
              <div className="flex gap-2 mt-4">
                <Button
                  onClick={() => {
                    setEditing(open);
                    setOpen(null);
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="tertiary"
                  onClick={async () => {
                    if (!window.confirm(`Delete "${open.title}"?`)) return;
                    try {
                      await calendarApi.remove(open.id);
                      setOpen(null);
                      await client.invalidateQueries({ queryKey: ['calendar'] });
                    } catch (err) {
                      toast.error(errorMessage(err));
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            )
          )}
        </Modal>
      )}

      {editing && (
        <FormModal
          title={existing ? 'Edit event' : 'Add event'}
          fields={fields}
          initial={{
            title: existing?.title ?? '',
            category: existing?.category ?? 'GENERAL',
            startAt: toLocalInput(new Date(editing.startAt)),
            endAt: existing?.endAt ? toLocalInput(new Date(existing.endAt)) : '',
            driverId: existing?.driverId ?? '',
            vehicleId: existing?.vehicleId ?? '',
            notes: existing?.notes ?? '',
          }}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            await calendarApi.save(values, existing?.id);
            await client.invalidateQueries({ queryKey: ['calendar'] });
            toast.success('Saved');
          }}
        />
      )}
    </div>
  );
}
