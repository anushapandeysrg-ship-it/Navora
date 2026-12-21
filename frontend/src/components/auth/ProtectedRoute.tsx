// =============================================================================
// components/auth/ProtectedRoute.tsx — Route guard for authenticated users
// =============================================================================

import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-base flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-cherry border-t-cherry rounded-full animate-spin mx-auto mb-4" />
          <p className="text-navora-muted font-body text-sm">Loading NAVORA...</p>
        </div>
      </div>
    );
  }

  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
}
