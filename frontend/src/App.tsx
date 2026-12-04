import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from './features/auth/LoginPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { RosterPage } from './features/roster/RosterPage';
import { RequestsPage } from './features/request/request';
import { NotificationsPage } from './features/notification/NotificationPage';
import { useAuthStore } from './store/authStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30,
      retry: 1,
    },
  },
});

function AuthenticatedRoutes() {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/dashboard" element={<RosterPage currentUser={user} />} />
        <Route path="/requests" element={<RequestsPage currentUser={user} />} />
        <Route path="/notifications" element={<NotificationsPage />} />

        <Route element={<ProtectedRoute allowedRoles={['operations_manager']} />}>
          <Route path="/roster" element={<RosterPage currentUser={user} />} />
          <Route
            path="/conflicts"
            element={<div className="sr-card">Conflicts — Phase 4</div>}
          />
          <Route
            path="/employees"
            element={<div className="sr-card">Employees — Phase 2</div>}
          />
          <Route
            path="/organization"
            element={<div className="sr-card">Organization — Phase 2</div>}
          />
          <Route
            path="/policies"
            element={<div className="sr-card">Policies — Phase 2</div>}
          />
          <Route
            path="/availability"
            element={<div className="sr-card">Availability — Phase 2</div>}
          />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/*" element={<AuthenticatedRoutes />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}