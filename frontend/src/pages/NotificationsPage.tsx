import { useState } from 'react';
import { NotificationList } from '../components/notifications/NotificationList';
import { inputClass } from '../components/resource/FormModal';
import { Button } from '../components/ui/Button';

const CATEGORIES = [
  ['NEW_ORDER', 'New order'],
  ['ASSIGNMENT', 'Assignment updated'],
  ['DELAYED', 'Delivery delayed'],
  ['COMPLETED', 'Delivery completed'],
  ['FAILED', 'Failed delivery'],
  ['DRIVER_UNAVAILABLE', 'Driver unavailable'],
  ['MAINTENANCE', 'Vehicle maintenance due'],
  ['RISK', 'Delivery risk'],
] as const;

export function NotificationsPage() {
  const [category, setCategory] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  return (
    <div className="max-w-3xl mx-auto space-y-3 animate-fade-in">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Type" className={`${inputClass} !w-auto !bg-bg-surface`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All types</option>
          {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <Button variant={unreadOnly ? 'primary' : 'tertiary'} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(!unreadOnly)}>
          Unread only
        </Button>
      </div>
      <div className="navora-card overflow-hidden">
        <NotificationList category={category || undefined} unread={unreadOnly ? 'true' : undefined} />
      </div>
      <p className="text-xs text-navora-muted">Shows the 50 most recent matches.</p>
    </div>
  );
}
