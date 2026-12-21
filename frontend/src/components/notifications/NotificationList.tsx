import { useState } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, Clock, Info } from 'lucide-react';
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

const tone: Record<NotificationType, { icon: typeof Info; border: string; chip: string }> = {
  INFO: { icon: Info, border: '!border-l-iron', chip: 'bg-iron text-white' },
  SUCCESS: { icon: CheckCircle2, border: '!border-l-iron', chip: 'bg-white border border-iron text-noir' },
  WARNING: { icon: Clock, border: '!border-l-gold', chip: 'bg-gold text-noir' },
  ALERT: { icon: AlertTriangle, border: '!border-l-cherry', chip: 'bg-cherry text-white' },
  ERROR: { icon: AlertTriangle, border: '!border-l-cherry', chip: 'bg-cherry text-white' },
};

function Icon({ type }: { type: NotificationType }) {
  const Shape = tone[type].icon;
  return <Shape className="w-3.5 h-3.5" aria-hidden="true" />;
}

function recordOf(entity: string | null) {
  const [kind, id] = entity?.split(':') ?? [];
  if (!id) return null;
  if (kind === 'order' || kind === 'delay' || kind === 'risk') return <OrderDetails id={id} />;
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
          <li key={n.id} className={clsx('flex gap-3 px-4 py-3 border-l-4 animate-slide-up', tone[n.type].border, !n.isRead && 'bg-bg-muted')}>
            <span className={clsx('w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0', tone[n.type].chip)}>
              <Icon type={n.type} />
            </span>
            <div className="min-w-0">
              <p className={clsx('text-sm text-ink', !n.isRead && 'font-semibold')}>
                {n.title}
                {!n.isRead && <span className="ml-2 inline-block w-2 h-2 rounded-full bg-cherry" aria-label="Unread" />}
              </p>
              <p className="text-xs text-navora-muted mt-0.5">{n.message}</p>
              <p className="text-xs text-navora-muted mt-1">{new Date(n.createdAt).toLocaleString()}</p>
              {recordOf(n.relatedEntity) && (
                <button type="button" className="text-xs text-cherry hover:underline mt-1 mr-3" onClick={() => setViewing(n.relatedEntity)}>
                  View
                </button>
              )}
              {canUpdate && (
                <button
                  type="button"
                  className="text-xs text-cherry hover:underline mt-1"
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
