import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Loader2, AlertCircle } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuthStore } from '../../store/authStore';

interface ChangePasswordResponse {
  message: string;
  access_token: string;
  token_type: string;
  password_change: boolean;
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const { token, user, mustChangePassword, setAuth, logout } = useAuthStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<ChangePasswordResponse>(
        '/auth/change-password',
        {
          new_password: newPassword,
          current_password: currentPassword || null,
        }
      );
      return data;
    },
    onSuccess: (data) => {
      // Replace restricted token with the full api:access token
      setAuth(data.access_token, { email: user?.email }, false);
      navigate('/dashboard', { replace: true });
    },
  });

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!mustChangePassword) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (newPassword.length < 8) {
      setValidationError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setValidationError('New password and confirm password do not match.');
      return;
    }

    changePasswordMutation.mutate();
  };

  const apiError =
    (changePasswordMutation.error as { response?: { data?: { detail?: string } } })
      ?.response?.data?.detail || 'Failed to update password. Please try again.';

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-slate-900 text-white rounded-xl">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Set New Password</h1>
            <p className="text-sm text-slate-500">
              First-time login requires changing your temporary password
            </p>
          </div>
        </div>

        {(validationError || changePasswordMutation.isError) && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{validationError || apiError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Current / Temporary Password
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Optional if not required"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-medium py-2.5 px-4 rounded-lg text-sm transition-colors cursor-pointer"
          >
            {changePasswordMutation.isPending && (
              <Loader2 className="w-4 h-4 animate-spin" />
            )}
            {changePasswordMutation.isPending ? 'Updating...' : 'Update Password & Continue'}
          </button>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            className="w-full text-center text-sm text-slate-500 hover:text-slate-700 pt-1 cursor-pointer"
          >
            Back to login
          </button>
        </form>
      </div>
    </div>
  );
}