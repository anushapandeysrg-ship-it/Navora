import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../services/dashboard';

export function useDashboard() {
  // Orders change from other pages, other users and the simulator
  return useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.get, staleTime: 0, refetchInterval: 30_000 });
}
