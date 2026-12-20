import { useState } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { OrderDetails } from '../details/OrderDetails';
import { DriverDetails } from '../details/DriverDetails';
import { VehicleDetails } from '../details/VehicleDetails';
import { Modal } from '../ui/Modal';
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

function recordOf(entity: string | null) {
  const [kind, id] = entity?.split(':') ?? [];
  if (!id) return null;
  if (kind === 'order' || kind === 'delay') return <OrderDetails id={id} />;
  if (kind === 'driver') return <DriverDetails id={id} />;
  if (kind === 'vehicle') return <VehicleDetails id={id} />;
  return null;
}

export function NotificationList({ category, unread }: { category?: string; unread?: 'true' } = {}) {
  const { user } = useAuth();
  const { data, isPending, isError, refetch } = useNotifications({ category, unread });
  const [viewing, setViewing] = useState<string | null>(null);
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
              {recordOf(n.relatedEntity) && (
                <button type="button" className="text-xs text-wine hover:underline mt-1 mr-3" onClick={() => setViewing(n.relatedEntity)}>
                  View
                </button>
              )}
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
      {viewing && (
        // Rendered on <body> so menus and cards cannot clip it
        createPortal(
          <Modal title="Related record" onClose={() => setViewing(null)}>{recordOf(viewing)}</Modal>,
          document.body
        )
      )}
    </div>
  );
}
