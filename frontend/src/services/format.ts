export const humanize = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ');

export const shortDay = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });

export const dateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—';

export function vehicleStatus(v: { status: string; trip: unknown }) {
  if (v.trip) return 'In use';
  return v.status === 'IN_MAINTENANCE' ? 'Under maintenance' : 'Available';
}

export function updatedAt(iso: string | null, now = Date.now()) {
  if (!iso) return 'No location yet';
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return `Location updated ${seconds}s ago`;
  if (seconds < 3600) return `Location updated ${Math.floor(seconds / 60)} min ago`;
  return `Location updated ${dateTime(iso)}`;
}
