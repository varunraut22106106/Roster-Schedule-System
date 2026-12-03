import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { NotificationItem } from '../../types/roster';

export function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: async () => {
      const { data } = await apiClient.get<NotificationItem[]>('/notifications/me');
      return data;
    },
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

  const deleteMutation = useMutation({
    mutationFn: async (userNotificationId: string) => {
      await apiClient.delete(`/notifications/${userNotificationId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-white p-5 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-indigo-600" />
          <h1 className="text-xl font-bold text-slate-900">Notifications</h1>
        </div>
        <button
          onClick={() => markAllReadMutation.mutate()}
          disabled={markAllReadMutation.isPending}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <CheckCheck className="w-4 h-4" />
          Mark all as read
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
        {isLoading ? (
          <div className="p-6 text-sm text-slate-500">Loading inbox...</div>
        ) : notifications.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No notifications yet.</div>
        ) : (
          notifications.map((item) => (
            <div
              key={item.user_notification_id}
              className={`p-4 flex items-start justify-between gap-4 ${
                item.is_read ? 'bg-white' : 'bg-indigo-50/40'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900">
                    {item.title}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {item.notification_type}
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-1">{item.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!item.is_read && (
                  <button
                    onClick={() =>
                      markReadMutation.mutate(item.user_notification_id)
                    }
                    className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
                <button
                  onClick={() =>
                    deleteMutation.mutate(item.user_notification_id)
                  }
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}