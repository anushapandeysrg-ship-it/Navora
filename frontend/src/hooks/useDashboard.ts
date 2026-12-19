import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../services/dashboard';

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.get });
}
