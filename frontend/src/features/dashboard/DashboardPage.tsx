import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useActiveRoster } from '../roster/useActiveRoster';
import type { components } from '../../api/schema';

type Conflict = components['schemas']['RosterConflictResponse'];
type Leave = components['schemas']['LeaveResponse'];
type CompOff = components['schemas']['CompOffResponse'];
type Employee = components['schemas']['EmployeeResponse'];

const MONTH_NAMES = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function DashboardPage() {
  const { activeRoster, activeGeneration, selectedGenId } = useActiveRoster();

  const { data: conflicts = [] } = useQuery({
    queryKey: ['conflicts', selectedGenId],
    queryFn: async () =>
      (
        await apiClient.get<Conflict[]>(
          `/rosters/generations/${selectedGenId}/conflicts`
        )
      ).data,
    enabled: Boolean(selectedGenId),
  });

  const { data: leaves = [] } = useQuery({
    queryKey: ['requests', 'leaves', 'all'],
    queryFn: async () => (await apiClient.get<Leave[]>('/requests/leaves')).data,
  });

  const { data: compOffs = [] } = useQuery({
    queryKey: ['requests', 'comp-offs', 'all'],
    queryFn: async () => (await apiClient.get<CompOff[]>('/requests/comp-offs')).data,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await apiClient.get<Employee[]>('/employees')).data,
  });

  const blockingConflicts = conflicts.filter((c) => c.status !== 'resolved').length;
  const pendingRequests =
    leaves.filter((l) => l.status === 'pending').length +
    compOffs.filter((c) => c.status === 'pending').length;
  const activeEmployees = employees.filter((e) => e.status === 'active').length;

  const rosterLabel = activeRoster
    ? `${MONTH_NAMES[activeRoster.month]} ${activeRoster.year} roster`
    : 'No active roster';

  const isPublished = activeRoster?.status === 'published';

  return (
    <div className="space-y-4">
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="sr-card">
          <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
            {rosterLabel}
          </h3>
          <div className="text-[30px] font-extrabold tracking-tight leading-none capitalize">
            {activeRoster?.status || '—'}
          </div>
          <p className="text-[var(--muted)] mt-2">
            {activeGeneration
              ? `Generation ${activeGeneration.generation_number} · ${activeGeneration.solver_status}`
              : 'No generation persisted yet'}
          </p>
        </div>

        <div className="sr-card">
          <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
            Blocking conflicts
          </h3>
          <div className="text-[30px] font-extrabold tracking-tight leading-none">
            {blockingConflicts}
          </div>
          <p className="text-[var(--muted)] mt-2">
            Must be resolved to publish
          </p>
        </div>

        <div className="sr-card">
          <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
            Pending requests
          </h3>
          <div className="text-[30px] font-extrabold tracking-tight leading-none">
            {pendingRequests}
          </div>
          <p className="text-[var(--muted)] mt-2">
            Leave and comp-off approvals
          </p>
        </div>

        <div className="sr-card">
          <h3 className="text-[13px] font-semibold text-[var(--muted)] mb-2">
            Employees
          </h3>
          <div className="text-[30px] font-extrabold tracking-tight leading-none">
            {activeEmployees}
          </div>
          <p className="text-[var(--muted)] mt-2">
            Active across organization
          </p>
        </div>
      </div>

      {/* Publish Checklist & Quick Actions */}
      <div className="flex flex-wrap gap-3.5">
        <div className="sr-card flex-[2_1_380px] space-y-3">
          <div>
            <h2 className="text-[15px] font-bold m-0">Publish checklist</h2>
            <p className="text-[var(--muted)] text-xs mt-0.5">
              Live status for {rosterLabel}
            </p>
          </div>

          <div className="space-y-1.5 text-sm">
            <div>{activeRoster ? '✓' : '◻'} Roster period created</div>
            <div>{activeGeneration ? '✓' : '◻'} Solver generation persisted</div>
            <div>
              {activeGeneration && blockingConflicts === 0 ? '✓' : '◻'} Every
              conflict resolved ({blockingConflicts} remaining)
            </div>
            <div>{isPublished ? '✓' : '◻'} Published to employees</div>
          </div>

          <div className="pt-1 flex flex-wrap gap-2">
            <Link to="/roster" className="sr-btn sr-btn-pri no-underline">
              Open roster
            </Link>
            {blockingConflicts > 0 && (
              <Link to="/conflicts" className="sr-btn no-underline">
                Review conflicts ({blockingConflicts})
              </Link>
            )}
          </div>
        </div>

        <div className="sr-card flex-[1_1_260px] space-y-2.5">
          <h2 className="text-[15px] font-bold m-0">Quick actions</h2>
          <p className="text-xs text-[var(--muted)]">
            Jump straight to daily operations
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <Link to="/requests" className="sr-btn justify-start no-underline">
              Review pending requests ({pendingRequests})
            </Link>
            <Link to="/employees" className="sr-btn justify-start no-underline">
              Manage employee assignments
            </Link>
            <Link to="/policies" className="sr-btn justify-start no-underline">
              Configure staffing & shift rules
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}