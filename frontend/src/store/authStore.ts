import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CurrentUser, UserRole } from '../types/roster';

interface AuthState {
  token: string | null;
  user: CurrentUser | null;
  setAuth: (token: string, profile?: Partial<CurrentUser>) => void;
  updateProfile: (profile: Partial<CurrentUser>) => void;
  logout: () => void;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,

      setAuth: (token, profile) => {
        const payload = decodeJwtPayload(token);
        const userId = (payload?.sub as string) || profile?.userId || '';
        const role = (payload?.role as UserRole) || profile?.role || 'employee';
        const employeeId =
          (payload?.employee_id as string) || profile?.employeeId;
        const email = profile?.email || (payload?.email as string) || '';

        set({
          token,
          user: {
            userId,
            role,
            employeeId,
            email,
            fullName: profile?.fullName || email.split('@')[0] || 'User',
            podId: profile?.podId,
            podName: profile?.podName,
          },
        });
      },

      updateProfile: (profile) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...profile } : null,
        })),

      logout: () => set({ token: null, user: null }),
    }),
    {
      name: 'roster-auth-storage',
    }
  )
);