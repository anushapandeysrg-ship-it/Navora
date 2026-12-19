import { clsx } from 'clsx';
import { useNotifications, useNotificationActions } from '../../hooks/useNotifications';
import { useAuth } from '../../context/AuthContext';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { Button } from '../ui/Button';
import type { NotificationType } from '../../types';

const dot: Record<NotificationType, string> = {
  INFO: 'bg-blush',
  SUCCESS: 'bg-status-success',
  WARNING: 'bg-status-warning',
  ALERT: 'bg-status-error',
  ERROR: 'bg-status-error',
};

export function NotificationList() {
  const { user } = useAuth();
  const { data, isPending, isError, refetch } = useNotifications();
  const { setRead, markAllRead } = useNotificationActions();
  const canUpdate = user?.role !== 'VIEWER';

  if (isPending) {
    return (
      <div className="p-4 space-y-3" aria-label="Loading notifications">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}
      </div>
    );
  }
  if (isError) {
    return <ErrorState title="Could not load notifications" onRetry={() => void refetch()} />;
  }
  if (data.items.length === 0) {
    return <EmptyState title="No notifications" message="New alerts will appear here." />;
  }

  return (
    <div>
      {canUpdate && data.unreadCount > 0 && (
        <div className="flex justify-end px-3 pt-2">
          <Button variant="ghost" className="!px-2 !py-1 !text-xs" onClick={() => markAllRead.mutate()}>
            Mark all read
          </Button>
        </div>
      )}
      <ul className="divide-y divide-navora-border">
        {data.items.map((n) => (
          <li key={n.id} className={clsx('flex gap-3 px-4 py-3', !n.isRead && 'bg-blush/10')}>
            <span className={clsx('w-2 h-2 rounded-full mt-1.5 flex-shrink-0', dot[n.type])} />
            <div className="min-w-0">
              <p className={clsx('text-sm text-espresso', !n.isRead && 'font-semibold')}>{n.title}</p>
              <p className="text-xs text-navora-muted mt-0.5">{n.message}</p>
              <p className="text-xs text-navora-muted/70 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
              {canUpdate && (
                <button
                  type="button"
                  className="text-xs text-rose hover:underline mt-1"
                  onClick={() => setRead.mutate({ id: n.id, isRead: !n.isRead })}
                >
                  Mark as {n.isRead ? 'unread' : 'read'}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
