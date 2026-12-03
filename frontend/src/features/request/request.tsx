import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X, Plus, Loader2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { CurrentUser, LeaveItem, LeaveStatus } from '../../types/roster';

interface RequestsPageProps {
  currentUser: CurrentUser;
}

export function RequestsPage({ currentUser }: RequestsPageProps) {
  const queryClient = useQueryClient();
  const isManager = currentUser.role === 'operations_manager';

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const { data: leaves = [], isLoading } = useQuery({
    queryKey: ['leaves', isManager ? 'all' : 'mine'],
    queryFn: async () => {
      const endpoint = isManager ? '/requests/leaves' : '/requests/my-leaves';
      const { data } = await apiClient.get<LeaveItem[]>(endpoint);
      return data;
    },
  });

  const createLeaveMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post('/requests/leaves', {
        start_date: startDate, // YYYY-MM-DD
        end_date: endDate,     // YYYY-MM-DD
        reason: reason || null,
      });
      return data;
    },
    onSuccess: () => {
      setStartDate('');
      setEndDate('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['leaves'] });
    },
  });

  const reviewLeaveMutation = useMutation({
    mutationFn: async ({
      leaveId,
      status,
    }: {
      leaveId: string;
      status: Extract<LeaveStatus, 'approved' | 'rejected'>;
    }) => {
      const { data } = await apiClient.patch(`/requests/leaves/${leaveId}/review`, {
        status,
        reviewed_by: currentUser.userId,
        review_notes: `Reviewed by ${currentUser.fullName}`,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leaves'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate) return;
    createLeaveMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200">
        <h1 className="text-xl font-bold text-slate-900">Leave & Comp-Off Requests</h1>
        <p className="text-sm text-slate-500">
          {isManager
            ? 'Review and approve team leave requests'
            : 'Submit leave requests and track approval status'}
        </p>
      </div>

      {/* Submit Leave Form (Employee & Pod Lead) */}
      {!isManager && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-white p-5 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Start Date
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              End Date
            </label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reason
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Personal leave / medical"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createLeaveMutation.isPending}
            className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2 px-4 rounded-lg cursor-pointer"
          >
            {createLeaveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Apply Leave
          </button>
        </form>
      )}

      {/* Leave List */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="p-6 text-sm text-slate-500">Loading requests...</div>
        ) : leaves.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No leave requests found.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                {isManager && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {leaves.map((leave) => (
                <tr key={leave.leave_id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {leave.employee_name || leave.employee_id.slice(0, 8)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {leave.start_date} → {leave.end_date}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{leave.reason || '—'}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold capitalize bg-slate-100 text-slate-700">
                      {leave.status}
                    </span>
                  </td>
                  {isManager && (
                    <td className="px-4 py-3 text-right space-x-2">
                      {leave.status === 'pending' && (
                        <>
                          <button
                            onClick={() =>
                              reviewLeaveMutation.mutate({
                                leaveId: leave.leave_id,
                                status: 'approved',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            onClick={() =>
                              reviewLeaveMutation.mutate({
                                leaveId: leave.leave_id,
                                status: 'rejected',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}