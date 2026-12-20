import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { notificationsApi } from '../services/notifications';

const queryKey = ['notifications'];

export function useNotifications(params: { category?: string; unread?: 'true' } = {}) {
  return useQuery({
    queryKey: [...queryKey, params],
    queryFn: () => notificationsApi.list(params),
    refetchInterval: 30_000,
  });
}

export function useNotificationActions() {
  const client = useQueryClient();
  const options = {
    onSuccess: () => client.invalidateQueries({ queryKey }),
    onError: () => {
      toast.error('Could not update notifications.');
    },
  };
  return {
    setRead: useMutation({
      mutationFn: ({ id, isRead }: { id: string; isRead: boolean }) => notificationsApi.setRead(id, isRead),
      ...options,
    }),
    markAllRead: useMutation({ mutationFn: notificationsApi.markAllRead, ...options }),
  };
}
