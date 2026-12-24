import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import {
  CalendarClock,
  ShieldCheck,
  Users,
  UserCheck,
  AlertTriangle,
  Sparkles,
  ChevronRight,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';
import { useAuthStore } from '../../store/authStore';
import type { UserRole } from '../../types/roster';

type LoginRequest =components['schemas']['LoginRequest'];
type TokenResponse =components['schemas']['TokenResponse']; 

interface RolePortalCard {
  role: UserRole;
  title: string;
  badge: string;
  desc: string;
  accent: string;
  btn: string;
  icon: React.ReactNode;
  demoEmail: string;
  demoLabel: string;
}

const PORTAL_CARDS: RolePortalCard[] = [
  {
    role: 'operations_manager',
    title: 'Operations Manager',
    badge: 'Admin & Solver',
    desc: 'Org structure, CP-SAT solver generation, conflict resolution & roster publication.',
    accent: 'border-indigo-600 bg-indigo-50/95 ring-2 ring-indigo-500/30',
    btn: 'bg-indigo-600 hover:bg-indigo-700',
    icon: <ShieldCheck className="w-5 h-5 text-indigo-600" />,
    demoEmail: 'aarav.sharma@smartroster.io',
    demoLabel: 'Aarav Sharma (aarav.sharma@smartroster.io)',
  },
  {
    role: 'pod_lead',
    title: 'Pod Lead',
    badge: 'Team Oversight',
    desc: 'Monitor pod-scoped published rosters, shift coverage & team leave balance.',
    accent: 'border-emerald-600 bg-emerald-50/95 ring-2 ring-emerald-500/30',
    btn: 'bg-emerald-600 hover:bg-emerald-700',
    icon: <Users className="w-5 h-5 text-emerald-600" />,
    demoEmail: 'priya.nair@smartroster.io',
    demoLabel: 'Priya Nair (priya.nair@smartroster.io)',
  },
  {
    role: 'employee',
    title: 'Employee',
    badge: 'Self-Service',
    desc: 'View personal monthly schedule, submit leave/comp-off requests & manage alerts.',
    accent: 'border-amber-600 bg-amber-50/95 ring-2 ring-amber-500/30',
    btn: 'bg-amber-600 hover:bg-amber-700',
    icon: <UserCheck className="w-5 h-5 text-amber-600" />,
    demoEmail: 'rohan.kulkarni@smartroster.io',
    demoLabel: 'Rohan Kulkarni (rohan.kulkarni@smartroster.io)',
  },
];

export function LoginPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);

  const [selectedPortalRole, setSelectedPortalRole] =
    useState<UserRole>('operations_manager');
  const [loginEmail, setLoginEmail] = useState<string>(PORTAL_CARDS[0].demoEmail);
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [roleMismatchError, setRoleMismatchError] = useState<string>('');

  const activeCard =
    PORTAL_CARDS.find((p) => p.role === selectedPortalRole) ?? PORTAL_CARDS[0];

  const handleSelectPortal = (role: UserRole) => {
    setSelectedPortalRole(role);
    setRoleMismatchError('');
    loginMutation.reset();
    const target = PORTAL_CARDS.find((p) => p.role === role);
    if (target) {
      setLoginEmail(target.demoEmail);
    }
  };

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginRequest) => {
      const { data } = await apiClient.post<TokenResponse>(
        '/auth/login',
        credentials
      );
      return data;
    },
    onSuccess: async (tokenData) => {
      setRoleMismatchError('');

      // First-time login: store restricted token & skip /auth/me
      if (tokenData.must_change_password) {
        setAuth(tokenData.access_token, { email: loginEmail }, true);
        navigate('/change-password', { replace: true });
        return;
      }

      setAuth(tokenData.access_token, { email: loginEmail }, false);

      let actualRole: UserRole | undefined =
        useAuthStore.getState().user?.role;

      // ...keep your existing /auth/me fetch, role-mismatch check, and navigate('/dashboard') below

      try {
        const { data: me } = await apiClient.get<Record<string, unknown>>(
          '/auth/me'
        );
        if (me && typeof me === 'object') {
          if (typeof me.role === 'string') {
            actualRole = me.role as UserRole;
          }
          updateProfile({
            employeeId:
              typeof me.employee_id === 'string' ? me.employee_id : undefined,
            role: actualRole,
            email: typeof me.email === 'string' ? me.email : loginEmail,
            fullName:
              typeof me.full_name === 'string' ? me.full_name : undefined,
          });
        }
      } catch {
        // Fallback to JWT claim already decoded in setAuth
      }

      if (actualRole && actualRole !== selectedPortalRole) {
        logout();
        const formattedActual = actualRole.replace('_', ' ');
        setRoleMismatchError(
          `Role mismatch: this account holds "${formattedActual}". Switch to that portal card above.`
        );
        return;
      }

      navigate('/dashboard', { replace: true });
    },
  });

  const handleLoginSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRoleMismatchError('');
    loginMutation.mutate({ email: loginEmail, password: loginPassword });
  };

  const apiErrorDetail = (
    loginMutation.error as { response?: { data?: { detail?: string } } } | null
  )?.response?.data?.detail;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 text-slate-900">
      <div className="max-w-5xl w-full mx-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 shadow-lg">
              <CalendarClock className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  Smart Roster
                </h1>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  CP-SAT Engine
                </span>
              </div>
              <p className="text-sm text-slate-400 mt-0.5">
                Enterprise Workforce Scheduling & Conflict Resolution Platform
              </p>
            </div>
          </div>

          
        </div>

        {/* 3-Section Role Login Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {PORTAL_CARDS.map((card) => {
            const selected = card.role === selectedPortalRole;
            return (
              <button
                key={card.role}
                type="button"
                onClick={() => handleSelectPortal(card.role)}
                className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
                  selected
                    ? `bg-white ${card.accent} shadow-xl`
                    : 'bg-slate-900/70 border-slate-800 text-slate-200 hover:bg-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`p-2.5 rounded-xl ${
                      selected ? 'bg-slate-100' : 'bg-slate-800'
                    }`}
                  >
                    {card.icon}
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                      selected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>
                <h2
                  className={`text-base font-bold ${
                    selected ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {card.title}
                </h2>
                <p
                  className={`text-xs mt-1 leading-relaxed ${
                    selected ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  {card.desc}
                </p>
                <div
                  className={`mt-3 pt-2.5 border-t text-[11px] flex items-center justify-between ${
                    selected
                      ? 'border-slate-200 text-indigo-700 font-medium'
                      : 'border-slate-800 text-slate-500'
                  }`}
                >
                  <span>
                    {selected ? 'Active Portal Selected' : 'Click to switch portal'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Credentials & Role Capabilities Panel */}
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-5">
          <div className="lg:col-span-2 bg-slate-900 text-white p-7 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-2">
                {activeCard.icon}
                <span>{activeCard.badge}</span>
              </div>
              <h3 className="text-2xl font-bold">{activeCard.title} Portal</h3>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                {activeCard.desc}
              </p>

              <div className="mt-6 p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  Default Role Account
                </div>
                <div className="text-xs text-slate-200 mt-1 font-mono">
                  {activeCard.demoLabel}
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>JWT HS256 + Role Verification</span>
              <span className="text-emerald-400 font-medium">RBAC Enforced</span>
            </div>
          </div>

          <div className="lg:col-span-3 p-7 sm:p-8">
            <div className="mb-5">
              <h3 className="text-lg font-bold text-slate-900">
                Sign in as {activeCard.title}
              </h3>
            </div>

            {(loginMutation.isError || roleMismatchError) && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {roleMismatchError ||
                    apiErrorDetail ||
                    'Invalid email or password. Please check your credentials.'}
                </span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={loginMutation.isPending}
                className={`w-full flex items-center justify-center gap-2 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-all cursor-pointer shadow-sm disabled:opacity-60 ${activeCard.btn}`}
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying {activeCard.title} Credentials...
                  </>
                ) : (
                  <>
                    Continue as {activeCard.title}
                    <ArrowUpRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}