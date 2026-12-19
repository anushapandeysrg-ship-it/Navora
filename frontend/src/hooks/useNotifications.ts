import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { notificationsApi } from '../services/notifications';

const queryKey = ['notifications'];

export function useNotifications() {
  return useQuery({ queryKey, queryFn: notificationsApi.list, refetchInterval: 60_000 });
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
