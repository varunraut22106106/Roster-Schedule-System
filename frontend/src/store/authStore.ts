import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole = 'operations_manager' | 'pod_lead' | 'employee';

export interface AuthUser {
  userId: string; // JWT 'sub'
  role: UserRole;
  employeeId?: string;
  email?: string;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  setAuth: (token: string, profile?: Partial<AuthUser>) => void;
  updateProfile: (profile: Partial<AuthUser>) => void;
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
        const role = ((payload?.role as UserRole) || profile?.role || 'employee');
        const employeeId = (payload?.employee_id as string) || profile?.employeeId;

        set({
          token,
          user: {
            userId,
            role,
            employeeId,
            email: profile?.email,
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