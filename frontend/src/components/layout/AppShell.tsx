import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  CalendarRange,
  AlertTriangle,
  Mail,
  Users,
  Network,
  Settings,
  SunMedium,
  Bell,
  LogOut,
  X,
  CheckCheck,
  Layers
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { apiClient } from '../../api/client';
import type { NotificationItem, UserRole } from '../../types/roster';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

const ACCENT_SWATCHES = [
  { hex: '#3b5bdb', label: 'Indigo' },
  { hex: '#0f9d8a', label: 'Teal' },
  { hex: '#d6336c', label: 'Rose' },
  { hex: '#e8890c', label: 'Amber' },
  { hex: '#2b2b33', label: 'Graphite' },
];

function applyAccentColor(hex: string) {
  document.documentElement.style.setProperty('--accent', hex);
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  document.documentElement.style.setProperty(
    '--on-accent',
    luminance > 0.4 ? '#111111' : '#ffffff'
  );
  localStorage.setItem('sr-accent', hex);
}

export function AppShell() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const location = useLocation();
  const queryClient = useQueryClient();

  const [accent, setAccent] = useState<string>(
    () => localStorage.getItem('sr-accent') || '#3b5bdb'
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    applyAccentColor(accent);
  }, [accent]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('sr-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      document.documentElement.dataset.theme = savedTheme;
    }
  }, []);

  const toggleTheme = () => {
    const html = document.documentElement;
    const isDark = html.dataset.theme
      ? html.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    const next = isDark ? 'light' : 'dark';
    html.dataset.theme = next;
    localStorage.setItem('sr-theme', next);
  };

  // Fetch notifications for header badge & slide-over drawer
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: async () => {
      const { data } = await apiClient.get<NotificationItem[]>('/notifications/me');
      return data;
    },
    enabled: Boolean(user),
  });

  const markReadMutation = useMutation({
    mutationFn: async (userNotificationId: string) => {
      await apiClient.patch(`/notifications/${userNotificationId}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await apiClient.patch('/notifications/read-all');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navByRole: Record<UserRole, NavItem[]> = {
    operations_manager: [
      { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { to: '/roster', label: 'Roster', icon: <CalendarRange className="w-4 h-4" /> },
      { to: '/conflicts', label: 'Conflicts', icon: <AlertTriangle className="w-4 h-4" /> },
      { to: '/requests', label: 'Requests', icon: <Mail className="w-4 h-4" /> },
      { to: '/employees', label: 'Employees', icon: <Users className="w-4 h-4" /> },
      { to: '/organization', label: 'Organization', icon: <Network className="w-4 h-4" /> },
      { to: '/pods', label: 'Pods', icon: <Layers className="w-4 h-4" /> },
      { to: '/policies', label: 'Policies', icon: <Settings className="w-4 h-4" /> },
      { to: '/availability', label: 'Availability', icon: <SunMedium className="w-4 h-4" /> },
    ],
    pod_lead: [
      { to: '/dashboard', label: 'My pod roster', icon: <CalendarRange className="w-4 h-4" /> },
      { to: '/requests', label: 'Requests', icon: <Mail className="w-4 h-4" /> },
    ],
    employee: [
      { to: '/dashboard', label: 'My schedule', icon: <CalendarRange className="w-4 h-4" /> },
      { to: '/requests', label: 'Leave & comp-off', icon: <Mail className="w-4 h-4" /> },
    ],
  };

  const role = user?.role || 'employee';
  const navItems = navByRole[role] || navByRole.employee;
  const activeItem = navItems.find((item) => location.pathname.startsWith(item.to));

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="app-aside">
        <div className="flex items-center gap-2.5 font-extrabold text-[16px] px-2 pb-4 tracking-tight">
          <div
            className="w-7 h-7 rounded-lg grid place-items-center text-[13px] font-bold shrink-0"
            style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            R
          </div>
          <span>Smart Roster</span>
        </div>

        <nav className="flex flex-row md:flex-col gap-1 flex-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-2.5 py-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[var(--soft2)] text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:bg-[var(--soft)]'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="sr-pill sr-pill-bad ml-auto">{item.badge}</span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User footer */}
        <div className="hidden md:flex flex-col gap-2 pt-3 mt-auto border-t border-[var(--line)] px-2">
          <div className="text-xs">
            <div className="font-bold truncate">{user?.fullName}</div>
            <div className="text-[var(--muted)] capitalize">
              {role.replace('_', ' ')}
            </div>
          </div>
          <button
            onClick={logout}
            className="sr-btn sr-btn-sm w-full justify-start text-[var(--muted)]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0">
        <header className="app-header">
          <h1 className="text-[18px] font-bold tracking-tight mr-auto m-0">
            {activeItem?.label || 'Smart Roster'}
          </h1>

          {/* Theme Swatches & Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {ACCENT_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                aria-label={sw.label}
                onClick={() => setAccent(sw.hex)}
                className="w-5 h-5 rounded-full cursor-pointer p-0 border-2 border-[var(--surface)]"
                style={{
                  background: sw.hex,
                  boxShadow:
                    accent.toLowerCase() === sw.hex
                      ? '0 0 0 2px var(--accent)'
                      : '0 0 0 1px var(--line)',
                }}
              />
            ))}

            <input
              type="color"
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              aria-label="Pick accent color"
              className="w-8 h-7 border border-[var(--line)] rounded-lg p-0.5 bg-[var(--surface)] cursor-pointer"
            />

            <button type="button" onClick={toggleTheme} className="sr-btn sr-btn-sm">
              Light/Dark
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative w-[34px] h-[34px] rounded-[9px] border border-[var(--line)] bg-[var(--surface)] grid place-items-center cursor-pointer hover:bg-[var(--soft)]"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] rounded-full text-[11px] font-bold grid place-items-center px-1"
                  style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <div className="app-page">
          <Outlet />
        </div>
      </main>

      {/* Slide-over Notification Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-20"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      <aside
        aria-label="Notifications"
        className={`fixed top-0 right-0 bottom-0 w-full max-w-[380px] bg-[var(--surface)] border-l border-[var(--line)] z-30 p-4 overflow-y-auto transition-transform duration-200 ${
          drawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--line)]">
          <h2 className="text-[16px] font-bold m-0">Notifications</h2>
          <button
            type="button"
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending || unreadCount === 0}
            className="sr-btn sr-btn-sm ml-auto"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close"
            className="sr-btn sr-btn-sm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[var(--line)]">
          {notifications.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-6">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.user_notification_id}
                onClick={() => {
                  if (!n.is_read) markReadMutation.mutate(n.user_notification_id);
                }}
                className={`flex gap-2.5 py-3 cursor-pointer ${
                  n.is_read ? 'pl-[18px]' : ''
                }`}
              >
                {!n.is_read && (
                  <span
                    className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                    style={{ background: 'var(--accent)' }}
                  />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-sm">{n.title}</div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">{n.message}</div>
                  <span className="inline-block font-mono text-[11px] text-[var(--muted)] bg-[var(--soft)] px-1.5 py-0.5 rounded mt-1">
                    {n.notification_type}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}