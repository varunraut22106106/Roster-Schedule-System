import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from './features/auth/LoginPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { RosterPage } from './features/roster/RosterPage';
import { RequestsPage } from './features/request/request';
import { NotificationsPage } from './features/notification/NotificationPage';
import { useAuthStore } from './store/authStore';
import { EmployeesPage } from './features/employees/EmployeePage';
import { OrganizationPage } from './features/organization/OrganizationPage';
import { PoliciesPage } from './features/policies/PolicyPage';
import { AvailabilityPage } from './features/availability/AvailabilityPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ConflictsPage } from './features/conflicts/ConflictsPage';
import { PodsPage } from './features/pods/PodsPage';
import { ChangePasswordPage } from './features/auth/ChangePassword';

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
        <Route
            path="/dashboard"
            element={
              user.role === 'operations_manager' ? (
                <DashboardPage />
              ) : (
                <RosterPage currentUser={user} />
              )
            }
          />
        <Route path="/requests" element={<RequestsPage currentUser={user} />} />
        <Route path="/notifications" element={<NotificationsPage />} />

        <Route element={<ProtectedRoute allowedRoles={['operations_manager']} />}>
          <Route path="/roster" element={<RosterPage currentUser={user} />} />
          <Route path="/conflicts" element={<ConflictsPage />} />
          <Route path="/employees" element={<EmployeesPage />} />
          <Route path="/organization" element={<OrganizationPage />} />
          <Route path="/pods" element={<PodsPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
          <Route path="/availability" element={<AvailabilityPage />} />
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
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/*" element={<AuthenticatedRoutes />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}