import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  ClipboardCheck,
  Building2,
  Users,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuthStore, type UserRole } from '../../store/authStore';
import { useQuery, useQueryClient } from '@tanstack/react-query';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Rosters',
    to: '/dashboard',
    icon: <CalendarDays className="w-4 h-4" />,
    roles: ['operations_manager', 'pod_lead', 'employee'],
  },
  {
    label: 'Leave & Comp-Off',
    to: '/requests',
    icon: <ClipboardCheck className="w-4 h-4" />,
    roles: ['operations_manager', 'pod_lead', 'employee'],
  },
  {
    label: 'Employees',
    to: '/employees',
    icon: <Users className="w-4 h-4" />,
    roles: ['operations_manager'],
  },
  {
    label: 'Organization & Policies',
    to: '/organization',
    icon: <Building2 className="w-4 h-4" />,
    roles: ['operations_manager'],
  },
  {
    label: 'Notifications',
    to: '/notifications',
    icon: <Bell className="w-4 h-4" />,
    roles: ['operations_manager', 'pod_lead', 'employee'],
  },
];

export function AppShell() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  // Poll unread notification count every 30s
  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ unread_count?: number } | number>(
        '/notifications/unread-count'
      );
      return typeof data === 'number' ? data : (data?.unread_count ?? 0);
    },
    refetchInterval: 30_000,
  });

  

  const visibleNav = NAV_ITEMS.filter((item) =>
    user ? item.roles.includes(user.role) : false
  );

    // Inside AppShell():
    const queryClient = useQueryClient();

    const handleLogout = () => {
    logout();
    queryClient.clear(); // Wipes cached data from the previous user's role
    navigate('/login', { replace: true });
    };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col">
        <div className="p-5 border-b border-slate-200">
          <div className="font-bold text-lg text-indigo-600">Smart Roster</div>
          <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
            {user?.role.replace('_', ' ')}
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.to === '/notifications' && !!unreadData && unreadData > 0 && (
                <span className="bg-indigo-600 text-white text-xs font-semibold px-2 py-0.5 rounded-full">
                  {unreadData}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="text-xs text-slate-500 truncate mb-2">{user?.email || user?.userId}</div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}