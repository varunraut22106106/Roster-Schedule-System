import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X, Plus } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';
import type { CurrentUser } from '../../types/roster';

type LeaveItem = components['schemas']['LeaveResponse'] & {
  employee_name?: string | null;
  requested_by_name?: string | null;
  reviewed_by_name?: string | null;
};

type CompOffItem = components['schemas']['CompOffResponse'] & {
  employee_name?: string | null;
  reviewed_by_name?: string | null;
};

type Employee = components['schemas']['EmployeeResponse'];

interface RequestsPageProps {
  currentUser: CurrentUser;
}

const STATUS_PILL: Record<string, string> = {
  pending: 'sr-pill-warn',
  approved: 'sr-pill-ok',
  credited: 'sr-pill-ok',
  rejected: 'sr-pill-bad',
  cancelled: 'sr-pill-bad',
};

export function RequestsPage({ currentUser }: RequestsPageProps) {
  const queryClient = useQueryClient();
  const isManager = currentUser.role === 'operations_manager';

  const [tab, setTab] = useState<'leave' | 'compoff'>('leave');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Manager Comp-off Credit Form
  const [showCreditForm, setShowCreditForm] = useState(false);
  const [creditEmpId, setCreditEmpId] = useState('');
  const [creditDays, setCreditDays] = useState(1);
  const [creditReason, setCreditReason] = useState('');

  // Employee Self-Service Forms
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [compOffDate, setCompOffDate] = useState('');
  const [compOffReason, setCompOffReason] = useState('');

  const { data: leaves = [], isLoading: loadingLeaves } = useQuery({
    queryKey: ['requests', 'leaves', isManager ? 'all' : 'mine'],
    queryFn: async () => {
      const endpoint = isManager ? '/requests/leaves' : '/requests/my-leaves';
      return (await apiClient.get<LeaveItem[]>(endpoint)).data;
    },
  });

  const { data: compOffs = [], isLoading: loadingCompOffs } = useQuery({
    queryKey: ['requests', 'comp-offs', isManager ? 'all' : 'mine'],
    queryFn: async () => {
      const endpoint = isManager ? '/requests/comp-offs' : '/requests/my-comp-offs';
      return (await apiClient.get<CompOffItem[]>(endpoint)).data;
    },
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await apiClient.get<Employee[]>('/employees')).data,
    enabled: isManager,
  });

  const reviewLeave = useMutation({
    mutationFn: async ({ leaveId, status }: { leaveId: string; status: 'approved' | 'rejected' }) =>
      apiClient.patch(`/requests/leaves/${leaveId}/review`, {
        status,
        reviewed_by: currentUser.employeeId,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests', 'leaves'] }),
  });

  const cancelLeave = useMutation({
    mutationFn: async (leaveId: string) =>
      apiClient.patch(`/requests/leaves/${leaveId}/cancel`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests', 'leaves'] }),
  });

  const reviewCompOff = useMutation({
    mutationFn: async ({ txId, status }: { txId: string; status: 'approved' | 'rejected' }) =>
      apiClient.patch(`/requests/comp-offs/${txId}/review`, {
        status,
        reviewed_by: currentUser.employeeId,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests', 'comp-offs'] }),
  });

  const creditCompOff = useMutation({
    mutationFn: async () =>
      apiClient.post('/requests/comp-offs/credit', {
        employee_id: creditEmpId || employees[0]?.employee_id,
        action: 'credit',
        balance_change: Math.abs(creditDays),
        reason: creditReason.trim() || 'Manager comp-off credit',
        created_by: currentUser.employeeId,
      }),
    onSuccess: () => {
      setCreditReason('');
      setShowCreditForm(false);
      queryClient.invalidateQueries({ queryKey: ['requests', 'comp-offs'] });
    },
  });

  const submitLeave = useMutation({
    mutationFn: async () =>
      apiClient.post('/requests/leaves', {
        employee_id: currentUser.employeeId,
        requested_by: currentUser.employeeId,
        start_date: startDate,
        end_date: endDate,
        reason: leaveReason.trim() || null,
      }),
    onSuccess: () => {
      setStartDate('');
      setEndDate('');
      setLeaveReason('');
      queryClient.invalidateQueries({ queryKey: ['requests', 'leaves'] });
    },
  });

  const submitCompOff = useMutation({
    mutationFn: async () =>
      apiClient.post('/requests/comp-offs', {
        employee_id: currentUser.employeeId,
        action: 'use_request',
        balance_change: -1,
        requested_date: compOffDate,
        reason: compOffReason.trim() || null,
        created_by: currentUser.employeeId,
      }),
    onSuccess: () => {
      setCompOffDate('');
      setCompOffReason('');
      queryClient.invalidateQueries({ queryKey: ['requests', 'comp-offs'] });
    },
  });

  const pendingLeaveCount = leaves.filter((l) => l.status === 'pending').length;
  const pendingCompOffCount = compOffs.filter((c) => c.status === 'pending').length;

  const filteredLeaves = leaves.filter(
    (l) => statusFilter === 'all' || l.status === statusFilter
  );
  const filteredCompOffs = compOffs.filter(
    (c) => statusFilter === 'all' || c.status === statusFilter
  );

  return (
    <div className="space-y-4">
      {/* Top Segmented Switch & Status Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex bg-[var(--soft)] rounded-[9px] p-1">
          <button
            type="button"
            onClick={() => setTab('leave')}
            className={`px-3.5 py-1.5 rounded-[7px] font-semibold border-0 cursor-pointer transition-all ${
              tab === 'leave'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_0_0_1px_var(--line)]'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            Leave ({pendingLeaveCount} pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('compoff')}
            className={`px-3.5 py-1.5 rounded-[7px] font-semibold border-0 cursor-pointer transition-all ${
              tab === 'compoff'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_0_0_1px_var(--line)]'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            Comp-off ({pendingCompOffCount} pending)
          </button>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {['all', 'pending', 'approved', 'rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`sr-btn sr-btn-sm capitalize ${statusFilter === st ? 'sr-btn-pri' : ''}`}
            >
              {st}
            </button>
          ))}
        </div>

        {isManager && tab === 'compoff' && (
          <button
            type="button"
            onClick={() => setShowCreditForm((prev) => !prev)}
            className="sr-btn sr-btn-pri sr-btn-sm ml-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Credit comp-off
          </button>
        )}
      </div>

      {/* Manager Comp-Off Credit Form */}
      {isManager && tab === 'compoff' && showCreditForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            creditCompOff.mutate();
          }}
          className="sr-card flex flex-wrap gap-2 items-end"
        >
          <div className="min-w-[200px]">
            <label className="block text-xs font-semibold mb-1">Employee</label>
            <select
              className="sr-input"
              value={creditEmpId || employees[0]?.employee_id || ''}
              onChange={(e) => setCreditEmpId(e.target.value)}
            >
              {employees.map((e) => (
                <option key={e.employee_id} value={e.employee_id}>
                  {e.full_name} ({e.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div className="w-28">
            <label className="block text-xs font-semibold mb-1">Days (+)</label>
            <input
              type="number"
              min={1}
              max={10}
              className="sr-input"
              value={creditDays}
              onChange={(e) => setCreditDays(Number(e.target.value))}
              required
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <input
              className="sr-input"
              placeholder="Worked holiday / weekend coverage..."
              value={creditReason}
              onChange={(e) => setCreditReason(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={creditCompOff.isPending} className="sr-btn sr-btn-pri">
            Grant credit
          </button>
        </form>
      )}

      {/* Employee Self-Service Apply Bar */}
      {!isManager && tab === 'leave' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitLeave.mutate();
          }}
          className="sr-card flex flex-wrap gap-2 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Start date</label>
            <input type="date" className="sr-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">End date</label>
            <input type="date" className="sr-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <input className="sr-input" placeholder="Optional reason..." value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
          </div>
          <button type="submit" disabled={submitLeave.isPending} className="sr-btn sr-btn-pri">
            Request leave
          </button>
        </form>
      )}

      {!isManager && tab === 'compoff' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCompOff.mutate();
          }}
          className="sr-card flex flex-wrap gap-2 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Date off</label>
            <input type="date" className="sr-input" value={compOffDate} onChange={(e) => setCompOffDate(e.target.value)} required />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <input className="sr-input" placeholder="Redeeming comp-off balance..." value={compOffReason} onChange={(e) => setCompOffReason(e.target.value)} />
          </div>
          <button type="submit" disabled={submitCompOff.isPending} className="sr-btn sr-btn-pri">
            Request comp-off
          </button>
        </form>
      )}

      {/* Leave Table */}
      {tab === 'leave' && (
        <div className="sr-card overflow-x-auto">
          <table className="sr-table">
            <thead>
              <tr>
                {isManager && <th>Employee</th>}
                <th>Dates</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Reviewed By</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loadingLeaves ? (
                <tr><td colSpan={6} className="text-[var(--muted)]">Loading leave requests...</td></tr>
              ) : filteredLeaves.length === 0 ? (
                <tr><td colSpan={6} className="text-[var(--muted)]">No leave requests found.</td></tr>
              ) : (
                filteredLeaves.map((l) => (
                  <tr key={l.leave_id}>
                    {isManager && (
                      <td className="font-semibold">
                        {l.employee_name || l.employee_id.slice(0, 8)}
                      </td>
                    )}
                    <td className="font-mono text-xs">
                      {l.start_date} → {l.end_date}
                    </td>
                    <td className="text-[var(--muted)] max-w-xs truncate">
                      {l.reason || '—'}
                    </td>
                    <td>
                      <span className={`sr-pill ${STATUS_PILL[l.status] || ''}`}>
                        {l.status}
                      </span>
                    </td>
                    <td className="text-xs text-[var(--muted)]">
                      {l.reviewed_by_name || (l.reviewed_by ? l.reviewed_by.slice(0, 8) : '—')}
                    </td>
                    <td className="text-right space-x-1.5">
                      {isManager && l.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={reviewLeave.isPending}
                            onClick={() => reviewLeave.mutate({ leaveId: l.leave_id, status: 'approved' })}
                            className="sr-btn sr-btn-sm sr-btn-pri"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={reviewLeave.isPending}
                            onClick={() => reviewLeave.mutate({ leaveId: l.leave_id, status: 'rejected' })}
                            className="sr-btn sr-btn-sm"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      {!isManager && l.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => cancelLeave.mutate(l.leave_id)}
                          className="sr-btn sr-btn-sm text-[var(--bad)]"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Comp-Off Table */}
      {tab === 'compoff' && (
        <div className="sr-card overflow-x-auto">
          <table className="sr-table">
            <thead>
              <tr>
                {isManager && <th>Employee</th>}
                <th>Action</th>
                <th>Date</th>
                <th>Balance Change</th>
                <th>Reason</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loadingCompOffs ? (
                <tr><td colSpan={7} className="text-[var(--muted)]">Loading comp-off transactions...</td></tr>
              ) : filteredCompOffs.length === 0 ? (
                <tr><td colSpan={7} className="text-[var(--muted)]">No comp-off transactions found.</td></tr>
              ) : (
                filteredCompOffs.map((c) => (
                  <tr key={c.transaction_id}>
                    {isManager && (
                      <td className="font-semibold">
                        {c.employee_name || c.employee_id.slice(0, 8)}
                      </td>
                    )}
                    <td className="font-mono text-xs">{c.action}</td>
                    <td className="font-mono text-xs">{c.requested_date || '—'}</td>
                    <td className="font-bold">
                      {c.balance_change > 0 ? `+${c.balance_change}` : c.balance_change}d
                    </td>
                    <td className="text-[var(--muted)] max-w-xs truncate">
                      {c.reason || '—'}
                    </td>
                    <td>
                      <span className={`sr-pill ${STATUS_PILL[c.status] || ''}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="text-right space-x-1.5">
                      {isManager && c.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={reviewCompOff.isPending}
                            onClick={() => reviewCompOff.mutate({ txId: c.transaction_id, status: 'approved' })}
                            className="sr-btn sr-btn-sm sr-btn-pri"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={reviewCompOff.isPending}
                            onClick={() => reviewCompOff.mutate({ txId: c.transaction_id, status: 'rejected' })}
                            className="sr-btn sr-btn-sm"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}