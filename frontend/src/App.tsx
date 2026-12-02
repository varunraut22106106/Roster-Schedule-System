import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from './features/auth/LoginPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<div className="text-lg font-semibold">Roster Dashboard (Next Step)</div>} />
              <Route path="/requests" element={<div className="text-lg font-semibold">Leave & Comp-Off (Next Step)</div>} />
              <Route path="/notifications" element={<div className="text-lg font-semibold">Notifications Inbox (Next Step)</div>} />

              <Route element={<ProtectedRoute allowedRoles={['operations_manager']} />}>
                <Route path="/employees" element={<div className="text-lg font-semibold">Employees Directory</div>} />
                <Route path="/organization" element={<div className="text-lg font-semibold">Organization & Policies</div>} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}