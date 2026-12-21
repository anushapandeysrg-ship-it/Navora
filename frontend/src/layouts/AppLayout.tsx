// =============================================================================
// layouts/AppLayout.tsx — Main application shell
//
// Structure:
//   <div class="app-shell">
//     <Sidebar />              — persistent left nav (wine-brown)
//     <div class="main-area">
//       <TopBar />             — top header with search, notifications, user
//       <main>                 — page content area
//         <Outlet />           — React Router renders page here
//       </main>
//     </div>
//   </div>
// =============================================================================

import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { Sidebar } from '../components/layout/Sidebar';
import { TopBar } from '../components/layout/TopBar';

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  useEscapeKey(sidebarOpen, closeSidebar);

  return (
    <div className="flex h-screen overflow-hidden bg-bg-base">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-noir/60 lg:hidden animate-fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main workspace */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <TopBar onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* keyed by path so navigating away clears a page error */}
          <ErrorBoundary key={pathname}>
            <div className="h-full animate-fade-in">
              <Outlet />
            </div>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
