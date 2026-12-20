import apiClient from './api';
import type { Payload } from './resources';

export const CATEGORIES = {
  DELIVERY: { label: 'Delivery', chip: 'bg-blush/40 text-espresso', dot: 'bg-blush' },
  DISPATCH: { label: 'Dispatch', chip: 'bg-terracotta/30 text-espresso', dot: 'bg-terracotta' },
  MAINTENANCE: { label: 'Maintenance', chip: 'bg-golden/40 text-espresso', dot: 'bg-golden' },
  SHIFT: { label: 'Driver shift', chip: 'bg-wine text-white', dot: 'bg-wine' },
  GENERAL: { label: 'General', chip: 'bg-bg-base text-espresso border border-navora-border', dot: 'bg-navora-border' },
} as const;

export type Category = keyof typeof CATEGORIES;
export type View = 'month' | 'week' | 'day';

export interface Entry {
  id: string;
  title: string;
  category: Category;
  startAt: string;
  endAt: string | null;
  notes: string | null;
  driverId: string | null;
  vehicleId: string | null;
  source: { kind: 'order' | 'vehicle'; id: string } | null;
}

export const calendarApi = {
  async list(from: Date, to: Date) {
    const res = await apiClient.get('/calendar', { params: { from: from.toISOString(), to: to.toISOString() } });
    return res.data.data as Entry[];
  },
  async save(data: Payload, id?: string) {
    await (id ? apiClient.patch(`/calendar/${id}`, data) : apiClient.post('/calendar', data));
  },
  async remove(id: string) {
    await apiClient.delete(`/calendar/${id}`);
  },
};

export const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** The days a view shows. Weeks start on Monday; a month is six full weeks. */
export function visibleDays(view: View, anchor: Date) {
  const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
  const start =
    view === 'day' ? addDays(anchor, 0)
    : view === 'week' ? mondayOf(anchor)
    : mondayOf(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  const count = view === 'day' ? 1 : view === 'week' ? 7 : 42;
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

export function step(view: View, anchor: Date, direction: 1 | -1) {
  if (view === 'month') return new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1);
  return addDays(anchor, direction * (view === 'week' ? 7 : 1));
}
