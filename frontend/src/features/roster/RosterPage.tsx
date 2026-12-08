import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, Sparkles, Send, Plus, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useActiveRoster } from './useActiveRoster';
import type { components } from '../../api/schema';
import type { CurrentUser } from '../../types/roster';

type EmployeeDay = components['schemas']['RosterEmployeeDayDetailResponse'];
type Assignment = components['schemas']['RosterAssignmentDetailResponse'];
type Conflict = components['schemas']['RosterConflictResponse'];
type Shift = components['schemas']['ShiftResponse'];
type Process = components['schemas']['ProcessResponse'];

interface ScopedRosterPayload {
  employee_days?: EmployeeDay[];
  days?: EmployeeDay[];
  assignments?: Assignment[];
}

interface RosterPageProps {
  currentUser: CurrentUser;
}

const MONTH_NAMES = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function RosterPage({ currentUser }: RosterPageProps) {
  const queryClient = useQueryClient();
  const isManager = currentUser.role === 'operations_manager';
  const isPodLead = currentUser.role === 'pod_lead';
  const isEmployee = currentUser.role === 'employee';

  const {
    rosters,
    activeRoster,
    selectedRosterId,
    setSelectedRosterId,
    generations,
    selectedGenId,
    setSelectedGenId,
  } = useActiveRoster();

  const [toast, setToast] = useState<string | null>(null);
  const [publishBlockedCount, setPublishBlockedCount] = useState<number>(0);

  // New Roster Modal
  const [showNewRoster, setShowNewRoster] = useState(false);
  const [newYear, setNewYear] = useState(2026);
  const [newMonth, setNewMonth] = useState(12);

  // Cell Edit Modal
  const [editingCell, setEditingCell] = useState<{
    day: EmployeeDay;
    assignment?: Assignment;
  } | null>(null);
  const [editShiftId, setEditShiftId] = useState('');
  const [editProcessId, setEditProcessId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // 1. Operations Manager: Load Generation Employee Days & Assignments
  const { data: managerDays = [], isLoading: loadingManagerDays } = useQuery({
    queryKey: ['rosters', selectedRosterId, 'generations', selectedGenId, 'employee-days'],
    queryFn: async () =>
      (
        await apiClient.get<EmployeeDay[]>(
          `/rosters/${selectedRosterId}/generations/${selectedGenId}/employee-days`
        )
      ).data,
    enabled: Boolean(selectedRosterId && selectedGenId && isManager),
  });

  const { data: managerAssignments = [] } = useQuery({
    queryKey: ['rosters', selectedRosterId, 'generations', selectedGenId, 'assignments'],
    queryFn: async () =>
      (
        await apiClient.get<Assignment[]>(
          `/rosters/${selectedRosterId}/generations/${selectedGenId}/assignments`
        )
      ).data,
    enabled: Boolean(selectedRosterId && selectedGenId && isManager),
  });

  // 2. Pod Lead: Load Published Pod Roster via GET /rosters/{roster_id}/my-pod
  const {
    data: podData,
    isLoading: loadingPod,
    error: podError,
  } = useQuery({
    queryKey: ['rosters', selectedRosterId, 'my-pod'],
    queryFn: async () =>
      (
        await apiClient.get<ScopedRosterPayload | EmployeeDay[]>(
          `/rosters/${selectedRosterId}/my-pod`
        )
      ).data,
    enabled: Boolean(selectedRosterId && isPodLead),
    retry: false,
  });

  // 3. Employee: Load Personal Schedule & Comp-Off Balance
  const {
    data: myScheduleData,
    isLoading: loadingMySchedule,
    error: myScheduleError,
  } = useQuery({
    queryKey: ['rosters', selectedRosterId, 'my-schedule'],
    queryFn: async () =>
      (
        await apiClient.get<ScopedRosterPayload | EmployeeDay[]>(
          `/rosters/${selectedRosterId}/my-schedule`
        )
      ).data,
    enabled: Boolean(selectedRosterId && isEmployee),
    retry: false,
  });

  const { data: compOffBalanceData } = useQuery({
    queryKey: ['requests', 'my-comp-offs', 'balance'],
    queryFn: async () =>
      (
        await apiClient.get<{ balance?: number; available_balance?: number } | number>(
          '/requests/my-comp-offs/balance'
        )
      ).data,
    enabled: isEmployee,
  });

  const { data: conflicts = [] } = useQuery({
    queryKey: ['conflicts', selectedGenId],
    queryFn: async () =>
      (
        await apiClient.get<Conflict[]>(
          `/rosters/generations/${selectedGenId}/conflicts`
        )
      ).data,
    enabled: Boolean(selectedGenId && isManager),
  });

  const { data: shifts = [] } = useQuery({
    queryKey: ['policies', 'shifts'],
    queryFn: async () => (await apiClient.get<Shift[]>('/policies/shifts')).data,
    enabled: isManager,
  });

  const { data: processes = [] } = useQuery({
    queryKey: ['organization', 'processes'],
    queryFn: async () => (await apiClient.get<Process[]>('/organization/processes')).data,
    enabled: isManager,
  });

  const createRoster = useMutation({
    mutationFn: async () =>
      (await apiClient.post('/rosters', { year: newYear, month: newMonth })).data,
    onSuccess: (created) => {
      setShowNewRoster(false);
      queryClient.invalidateQueries({ queryKey: ['rosters'] });
      setSelectedRosterId(created.roster_id);
      showNotice('New roster period created.');
    },
  });

  const generatePreview = useMutation({
    mutationFn: async () =>
      (await apiClient.post(`/rosters/${selectedRosterId}/generate-preview`)).data,
    onSuccess: () => showNotice('Preview generated – nothing saved yet.'),
  });

  const generateRoster = useMutation({
    mutationFn: async () =>
      (await apiClient.post(`/rosters/${selectedRosterId}/generate`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rosters', selectedRosterId, 'generations'] });
      showNotice('Solver generation saved.');
    },
  });

  const publishRoster = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/rosters/${selectedRosterId}/publish`, {
          generation_id: selectedGenId,
          accept_unresolved_conflicts: false,
        })
      ).data,
    onSuccess: () => {
      setPublishBlockedCount(0);
      queryClient.invalidateQueries({ queryKey: ['rosters'] });
      showNotice('Roster published to all employees.');
    },
  });

  const saveCellAssignment = useMutation({
    mutationFn: async () => {
      if (!editingCell || !activeRoster) return;
      const shift = shifts.find((s) => s.shift_id === (editShiftId || shifts[0]?.shift_id));
      const procId = editProcessId || processes[0]?.process_id;
      if (!shift || !procId) return;

      const dateStr = editingCell.day.roster_date;
      const startsAt = `${dateStr}T${shift.start_time}`;
      const endsAt = `${dateStr}T${shift.end_time}`;

      if (editingCell.assignment) {
        return apiClient.patch(
          `/rosters/generations/${selectedGenId}/assignments/${editingCell.assignment.assignment_id}`,
          {
            shift_id: shift.shift_id,
            process_id: procId,
            starts_at: startsAt,
            ends_at: endsAt,
          }
        );
      } else {
        return apiClient.post(`/rosters/generations/${selectedGenId}/assignments`, {
          generation_id: selectedGenId,
          employee_day_id: editingCell.day.employee_day_id,
          employee_id: editingCell.day.employee_id,
          process_id: procId,
          shift_id: shift.shift_id,
          starts_at: startsAt,
          ends_at: endsAt,
          allocation_minutes: 480,
        });
      }
    },
    onSuccess: () => {
      setEditingCell(null);
      setEditError(null);
      queryClient.invalidateQueries({
        queryKey: ['rosters', selectedRosterId, 'generations', selectedGenId],
      });
      showNotice('Assignment updated.');
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Constraint violation: server rejected this edit.';
      setEditError(typeof detail === 'string' ? detail : JSON.stringify(detail));
    },
  });

  const deleteCellAssignment = useMutation({
    mutationFn: async (assignmentId: string) =>
      apiClient.delete(`/rosters/generations/${selectedGenId}/assignments/${assignmentId}`),
    onSuccess: () => {
      setEditingCell(null);
      queryClient.invalidateQueries({
        queryKey: ['rosters', selectedRosterId, 'generations', selectedGenId],
      });
      showNotice('Assignment cleared.');
    },
  });

  const handlePublishClick = () => {
    const unresolved = conflicts.filter((c) => c.status !== 'resolved').length;
    if (unresolved > 0) {
      setPublishBlockedCount(unresolved);
      return;
    }
    publishRoster.mutate();
  };

  // Normalize days & assignments across all 3 roles
  const extractDays = (payload?: ScopedRosterPayload | EmployeeDay[]) =>
    Array.isArray(payload) ? payload : payload?.employee_days || payload?.days || [];
  const extractAssignments = (payload?: ScopedRosterPayload | EmployeeDay[]) =>
    Array.isArray(payload) ? [] : payload?.assignments || [];

  const employeeDays = isManager
    ? managerDays
    : isPodLead
      ? extractDays(podData)
      : extractDays(myScheduleData);

  const assignments = isManager
    ? managerAssignments
    : isPodLead
      ? extractAssignments(podData)
      : extractAssignments(myScheduleData);

  const loadingDays = isManager
    ? loadingManagerDays
    : isPodLead
      ? loadingPod
      : loadingMySchedule;

  const scopedError = isPodLead ? podError : isEmployee ? myScheduleError : null;
  const scopedErrorMessage =
    (scopedError as { response?: { data?: { detail?: string } } })?.response?.data?.detail;

  // Build 31-day matrix grouped by employee
  const daysInMonth = activeRoster
    ? new Date(activeRoster.year, activeRoster.month, 0).getDate()
    : 31;

  const assignmentByDayId = new Map(
    assignments.map((a) => [a.employee_day_id, a])
  );

  const conflictDates = new Set(
    conflicts
      .filter((c) => c.status !== 'resolved' && c.conflict_date)
      .map((c) => c.conflict_date!)
  );

  const employeeMap = new Map<
    string,
    { name: string; code: string; days: Map<number, EmployeeDay> }
  >();

  employeeDays.forEach((d) => {
    const dayNum = Number(d.roster_date.split('-')[2]);
    if (!employeeMap.has(d.employee_id)) {
      employeeMap.set(d.employee_id, {
        name: d.employee_name || currentUser.fullName,
        code: d.employee_code || '',
        days: new Map(),
      });
    }
    employeeMap.get(d.employee_id)!.days.set(dayNum, d);
  });

  const rows = Array.from(employeeMap.entries());

  // Employee KPI Card Computations (Today, Next Day Off, Comp-Off Balance)
  const todayIso = new Date().toISOString().slice(0, 10);
  const sortedMyDays = [...employeeDays].sort((a, b) =>
    a.roster_date.localeCompare(b.roster_date)
  );
  const todayRecord = sortedMyDays.find((d) => d.roster_date === todayIso) || sortedMyDays[0];
  const todayAssignment = todayRecord
    ? assignmentByDayId.get(todayRecord.employee_day_id)
    : undefined;

  const nextOffRecord = sortedMyDays.find(
    (d) =>
      d.roster_date >= todayIso &&
      ['weekly_off', 'leave', 'comp_off', 'holiday'].includes(d.status)
  );

  const formatShortDate = (iso?: string) => {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return `${SHORT_DAYS[dt.getDay()]} ${d}`;
  };

  const resolvedBalance =
    typeof compOffBalanceData === 'number'
      ? compOffBalanceData
      : compOffBalanceData?.available_balance ?? compOffBalanceData?.balance ?? 0;

  const getCellVisual = (day?: EmployeeDay, asgn?: Assignment) => {
    if (!day) return { cls: 'O', label: '–' };
    if (day.status === 'leave' || day.status === 'comp_off') return { cls: 'L', label: 'L' };
    if (day.status === 'weekly_off' || day.status === 'holiday' || day.status === 'unavailable') {
      return { cls: 'O', label: '–' };
    }
    if (asgn) {
      const firstLetter = (asgn.shift_name?.[0] || 'M').toUpperCase();
      const cls = ['M', 'A', 'N'].includes(firstLetter) ? firstLetter : 'M';
      return { cls, label: firstLetter };
    }
    return { cls: 'O', label: '·' };
  };

  return (
    <div className="space-y-4">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Month"
          className="sr-input w-48"
          value={selectedRosterId}
          onChange={(e) => setSelectedRosterId(e.target.value)}
        >
          {rosters.map((r) => (
            <option key={r.roster_id} value={r.roster_id}>
              {MONTH_NAMES[r.month]} {r.year} ({r.status})
            </option>
          ))}
        </select>

        {isPodLead && (
          <span className="text-xs text-[var(--muted)]">
            Published roster, scoped to your pod ({rows.length} members)
          </span>
        )}

        {isEmployee && (
          <span className="text-xs text-[var(--muted)]">
            Published personal schedule
          </span>
        )}

        {isManager && generations.length > 0 && (
          <select
            aria-label="Generation"
            className="sr-input w-44"
            value={selectedGenId}
            onChange={(e) => setSelectedGenId(e.target.value)}
          >
            {generations.map((g) => (
              <option key={g.generation_id} value={g.generation_id}>
                Gen #{g.generation_number} · {g.solver_status}
              </option>
            ))}
          </select>
        )}

        {isManager && (
          <>
            <button
              type="button"
              onClick={() => setShowNewRoster((prev) => !prev)}
              className="sr-btn"
            >
              <Plus className="w-4 h-4" />
              New roster
            </button>
            <button
              type="button"
              disabled={!selectedRosterId || generatePreview.isPending}
              onClick={() => generatePreview.mutate()}
              className="sr-btn"
            >
              <Sparkles className="w-4 h-4" />
              {generatePreview.isPending ? 'Previewing...' : 'Generate preview'}
            </button>
            <button
              type="button"
              disabled={!selectedRosterId || generateRoster.isPending}
              onClick={() => generateRoster.mutate()}
              className="sr-btn"
            >
              <Play className="w-4 h-4" />
              {generateRoster.isPending ? 'Generating...' : 'Generate'}
            </button>
            <button
              type="button"
              disabled={!selectedGenId || publishRoster.isPending}
              onClick={handlePublishClick}
              className="sr-btn sr-btn-pri ml-auto"
            >
              <Send className="w-4 h-4" />
              Publish
            </button>
          </>
        )}
      </div>

      {/* Employee Summary KPI Cards */}
      {isEmployee && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sr-card">
            <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
              {todayRecord?.roster_date === todayIso ? 'Today' : 'Next scheduled day'}
            </h3>
            <div className="text-[28px] font-extrabold tracking-tight leading-none capitalize">
              {todayAssignment?.shift_name ||
                todayRecord?.status.replace('_', ' ') ||
                '—'}
            </div>
            <p className="text-[var(--muted)] mt-2">
              {todayAssignment?.process_name ||
                (todayRecord ? todayRecord.roster_date : 'No published shift')}
            </p>
          </div>

          <div className="sr-card">
            <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
              Next day off
            </h3>
            <div className="text-[28px] font-extrabold tracking-tight leading-none">
              {formatShortDate(nextOffRecord?.roster_date)}
            </div>
            <p className="text-[var(--muted)] mt-2 capitalize">
              {nextOffRecord ? nextOffRecord.status.replace('_', ' ') : 'None upcoming'}
            </p>
          </div>

          <div className="sr-card">
            <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
              Comp-off balance
            </h3>
            <div className="text-[28px] font-extrabold tracking-tight leading-none">
              {resolvedBalance} {resolvedBalance === 1 ? 'day' : 'days'}
            </div>
            <p className="text-[var(--muted)] mt-2">
              Available to redeem
            </p>
          </div>
        </div>
      )}

      {/* Create Roster Form */}
      {isManager && showNewRoster && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoster.mutate();
          }}
          className="sr-card flex flex-wrap items-end gap-2"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Year</label>
            <input
              type="number"
              className="sr-input w-28"
              value={newYear}
              onChange={(e) => setNewYear(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Month (1-12)</label>
            <input
              type="number"
              min={1}
              max={12}
              className="sr-input w-28"
              value={newMonth}
              onChange={(e) => setNewMonth(Number(e.target.value))}
              required
            />
          </div>
          <button type="submit" disabled={createRoster.isPending} className="sr-btn sr-btn-pri">
            Create
          </button>
          <button type="button" onClick={() => setShowNewRoster(false)} className="sr-btn">
            Cancel
          </button>
        </form>
      )}

      {/* Publish Guardrail Banner */}
      {isManager && publishBlockedCount > 0 && (
        <div
          role="alert"
          className="rounded-[10px] px-3.5 py-2.5 flex flex-wrap items-center gap-2 border"
          style={{
            borderColor: 'color-mix(in oklab, var(--bad) 40%, var(--line))',
            background: 'color-mix(in oklab, var(--bad) 8%, var(--surface))',
          }}
        >
          <b>Can’t publish yet.</b>
          <span>
            {publishBlockedCount} conflicts are still open or ignored. Resolve every
            conflict, then publish again.
          </span>
          <Link to="/conflicts" className="sr-btn sr-btn-sm ml-auto no-underline">
            Review conflicts
          </Link>
        </div>
      )}

      {/* 31-Day Roster Matrix */}
      <div className="sr-card">
        {loadingDays ? (
          <p className="text-sm text-[var(--muted)]">Loading schedule grid...</p>
        ) : scopedError ? (
          <p className="text-sm text-[var(--muted)]">
            {typeof scopedErrorMessage === 'string'
              ? scopedErrorMessage
              : 'This roster has not been published yet. Once published by Operations, your schedule will appear here.'}
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            {isManager
              ? 'No schedule data yet. Click Generate to run the solver for this month.'
              : 'No published shifts found for this period.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="roster-grid">
              <thead>
                <tr>
                  <th></th>
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const dayNum = i + 1;
                    const date = activeRoster
                      ? new Date(activeRoster.year, activeRoster.month - 1, dayNum)
                      : new Date(2026, 11, dayNum);
                    const w = date.getDay();
                    return (
                      <th key={dayNum} className={w % 6 === 0 ? 'we' : ''}>
                        {dayNum}
                        <br />
                        {'SMTWTFS'[w]}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map(([empId, emp]) => (
                  <tr key={empId}>
                    <td className="nm">{emp.name}</td>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const dayNum = i + 1;
                      const dayObj = emp.days.get(dayNum);
                      const asgn = dayObj
                        ? assignmentByDayId.get(dayObj.employee_day_id)
                        : undefined;
                      const { cls, label } = getCellVisual(dayObj, asgn);
                      return (
                        <td key={dayNum}>
                          <div
                            role={isManager ? 'button' : undefined}
                            tabIndex={0}
                            title={`${emp.name} · ${dayObj?.roster_date || ''} (${asgn?.shift_name || dayObj?.status || ''})`}
                            onClick={() => {
                              if (isManager && dayObj) {
                                setEditError(null);
                                setEditShiftId(asgn?.shift_id || shifts[0]?.shift_id || '');
                                setEditProcessId(asgn?.process_id || processes[0]?.process_id || '');
                                setEditingCell({ day: dayObj, assignment: asgn });
                              }
                            }}
                            className={`shift-cell ${cls} ${!isManager ? '!cursor-default' : ''}`}
                          >
                            {label}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Coverage Row (Operations Manager only) */}
                {isManager && (
                  <tr>
                    <td className="nm text-[var(--muted)]">Coverage</td>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const dayNum = i + 1;
                      const dateStr = activeRoster
                        ? `${activeRoster.year}-${String(activeRoster.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
                        : '';
                      const hasGap = conflictDates.has(dateStr);
                      return (
                        <td key={dayNum}>
                          <div className={`shift-cell ${hasGap ? 'gap' : ''}`}>
                            {hasGap ? '!' : '✓'}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Legend */}
        <div className="flex gap-3 flex-wrap mt-3 text-xs text-[var(--muted)]">
          <span><span className="shift-cell M inline-grid w-6 h-[22px] align-middle mr-1">M</span>Morning</span>
          <span><span className="shift-cell A inline-grid w-6 h-[22px] align-middle mr-1">A</span>Afternoon</span>
          <span><span className="shift-cell N inline-grid w-6 h-[22px] align-middle mr-1">N</span>Night</span>
          <span><span className="shift-cell O inline-grid w-6 h-[22px] align-middle mr-1">–</span>Weekly off</span>
          <span><span className="shift-cell L inline-grid w-6 h-[22px] align-middle mr-1">L</span>Leave</span>
          {isManager && (
            <span><span className="shift-cell gap inline-grid w-6 h-[22px] align-middle mr-1">!</span>Coverage gap</span>
          )}
        </div>

        {isManager && (
          <p className="text-xs text-[var(--muted)] mt-3 mb-0">
            Select any cell to edit an assignment. Edits that break an employee’s hard
            constraints are rejected by the server.
          </p>
        )}
      </div>

      {/* Cell Assignment Modal (Manager Only) */}
      {isManager && editingCell && (
        <div className="fixed inset-0 bg-black/30 z-40 grid place-items-center p-4">
          <div className="sr-card w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold m-0">
                Edit Assignment — {editingCell.day.employee_name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="sr-btn sr-btn-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--muted)] m-0">
              Date: <b>{editingCell.day.roster_date}</b> · Current day status:{' '}
              <b>{editingCell.day.status}</b>
            </p>

            {editError && (
              <div
                className="text-xs p-2.5 rounded-lg border"
                style={{
                  borderColor: 'var(--bad)',
                  color: 'var(--bad)',
                  background: 'color-mix(in oklab, var(--bad) 10%, var(--surface))',
                }}
              >
                {editError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">Shift</label>
              <select
                className="sr-input"
                value={editShiftId}
                onChange={(e) => setEditShiftId(e.target.value)}
              >
                {shifts.map((s) => (
                  <option key={s.shift_id} value={s.shift_id}>
                    {s.shift_name} ({s.start_time} – {s.end_time})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Process</label>
              <select
                className="sr-input"
                value={editProcessId}
                onChange={(e) => setEditProcessId(e.target.value)}
              >
                {processes.map((p) => (
                  <option key={p.process_id} value={p.process_id}>
                    {p.process_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={saveCellAssignment.isPending}
                onClick={() => saveCellAssignment.mutate()}
                className="sr-btn sr-btn-pri"
              >
                Save assignment
              </button>
              {editingCell.assignment && (
                <button
                  type="button"
                  disabled={deleteCellAssignment.isPending}
                  onClick={() =>
                    deleteCellAssignment.mutate(editingCell.assignment!.assignment_id)
                  }
                  className="sr-btn text-[var(--bad)]"
                >
                  Clear shift
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="sr-btn ml-auto"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--ink)',
            color: 'var(--bg)',
            padding: '9px 16px',
            borderRadius: '9px',
            zIndex: 50,
            fontWeight: 600,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}