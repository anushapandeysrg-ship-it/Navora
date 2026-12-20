import { useAuth } from '../context/AuthContext';

// Only hides controls; the backend enforces the same rules.
export function useRole() {
  const role = useAuth().user?.role ?? 'VIEWER';
  const canManage = role === 'ADMIN' || role === 'OPERATIONS_MANAGER';
  return { canManage, canOperate: canManage || role === 'DISPATCHER' };
}
