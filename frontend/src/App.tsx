// =============================================================================
// App.tsx — Root component with routing
// =============================================================================

import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { OrdersPage } from './pages/OrdersPage';
import { DriversPage } from './pages/DriversPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DispatchPage } from './pages/DispatchPage';
import { RoutesPage } from './pages/RoutesPage';
import { AICopilotPage } from './pages/AICopilotPage';
import { CalendarPage } from './pages/CalendarPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { LiveFleetPage } from './pages/LiveFleetPage';
import { ProfilePage } from './pages/ProfilePage';
import {
  SettingsPage,
} from './pages/PlaceholderPages';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected application routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard"   element={<DashboardPage />} />
            <Route path="/fleet"       element={<LiveFleetPage />} />
            <Route path="/orders"      element={<OrdersPage />} />
            <Route path="/dispatch"    element={<DispatchPage />} />
            <Route path="/drivers"     element={<DriversPage />} />
            <Route path="/vehicles"    element={<VehiclesPage />} />
            <Route path="/routes"      element={<RoutesPage />} />
            <Route path="/analytics"   element={<AnalyticsPage />} />
            <Route path="/copilot"     element={<AICopilotPage />} />
            <Route path="/settings"    element={<SettingsPage />} />
            <Route path="/calendar"    element={<CalendarPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/profile"     element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}
