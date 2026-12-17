import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';

export function useRole() {
  const { user, hasRole, isAdmin, isStaff, isGuest } = useAuth();
  return { user, hasRole, isAdmin, isStaff, isGuest };
}

export function useDashboardQuery() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['dashboard'],
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
}
