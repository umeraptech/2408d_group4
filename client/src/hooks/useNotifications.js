import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { notificationApi } from '../api/notification.api';
import { useAuth } from './useAuth';
import { useSocket } from './useSocket';

export function useNotifications() {
  const { isAuthenticated } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.list({ limit: 20 }),
    enabled: isAuthenticated,
    staleTime: 15_000,
  });

  const unreadQuery = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => notificationApi.unreadCount(),
    enabled: isAuthenticated,
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const unsubscribe = subscribe('notification:new', (payload) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
      if (payload?.title) toast(payload.title, { icon: '🔔' });
    });
    return unsubscribe;
  }, [isAuthenticated, subscribe, queryClient]);

  return {
    notifications: query.data?.notifications || [],
    unreadCount: unreadQuery.data?.unreadCount || 0,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
