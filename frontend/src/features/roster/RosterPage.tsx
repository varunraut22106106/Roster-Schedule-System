import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Send,
  ShieldAlert,
  Loader2,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';
import type { CurrentUser, RosterConflict, ConflictStatus } from '../../types/roster';

type RosterResponse = components['schemas']['RosterResponse'];
type RosterGenerationResponse = components['schemas']['RosterGenerationResponse'];

interface RosterPageProps {
  currentUser: CurrentUser;
}

export function RosterPage({ currentUser }: RosterPageProps) {
  const queryClient = useQueryClient();
  const [selectedRosterId, setSelectedRosterId] = useState<string>('');
  const [selectedGenId, setSelectedGenId] = useState<string>('');
  const [isConflictDrawerOpen, setIsConflictDrawerOpen] = useState(false);

  const isManager = currentUser.role === 'operations_manager';

  // 1. Fetch all rosters
  const { data: rosters = [], isLoading: loadingRosters } = useQuery({
    queryKey: ['rosters'],
    queryFn: async () => {
      const { data } = await apiClient.get<RosterResponse[]>('/rosters');
      if (data.length > 0 && !selectedRosterId) {
        setSelectedRosterId(data[0].roster_id);
      }
      return data;
    },
  });

  const activeRoster = rosters.find((r) => r.roster_id === selectedRosterId);

  // 2. Fetch generations for selected roster
  const { data: generations = [] } = useQuery({
    queryKey: ['rosters', selectedRosterId, 'generations'],
    enabled: !!selectedRosterId,
    queryFn: async () => {
      const { data } = await apiClient.get<RosterGenerationResponse[]>(
        `/rosters/${selectedRosterId}/generations`
      );
      if (data.length > 0 && !selectedGenId) {
        setSelectedGenId(data[data.length - 1].generation_id);
      }
      return data;
    },
  });

  // 3. Fetch conflicts for active generation
  const { data: conflicts = [] } = useQuery({
    queryKey: ['generations', selectedGenId, 'conflicts'],
    enabled: !!selectedGenId && isManager,
    queryFn: async () => {
      const { data } = await apiClient.get<RosterConflict[]>(
        `/rosters/generations/${selectedGenId}/conflicts`
      );
      return data;
    },
  });

  // Strict publication rule: BOTH 'open' and 'ignored' block publication
  const blockingConflicts = conflicts.filter((c) => c.status !== 'resolved');

  // 4. Trigger CP-SAT Solver Generation
  const generateMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post(
        `/rosters/${selectedRosterId}/generate`
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['rosters', selectedRosterId, 'generations'],
      });
    },
  });

  // 5. Publish Roster Mutation
  const publishMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post(
        `/rosters/${selectedRosterId}/publish`,
        {
          generation_id: selectedGenId,
          accept_unresolved_conflicts: false,
        }
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rosters'] });
    },
  });

  if (loadingRosters) {
    return (
      <div className="flex items-center gap-2 text-slate-600 p-6">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading rosters...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {currentUser.role === 'operations_manager'
              ? 'Master Roster Control'
              : currentUser.role === 'pod_lead'
              ? 'My Pod Published Roster'
              : 'My Monthly Schedule'}
          </h1>
          <p className="text-sm text-slate-500">
            Signed in as {currentUser.fullName} ({currentUser.role.replace('_', ' ')})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedRosterId}
            onChange={(e) => {
              setSelectedRosterId(e.target.value);
              setSelectedGenId('');
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {rosters.map((r) => (
              <option key={r.roster_id} value={r.roster_id}>
                {r.year}-{String(r.month).padStart(2, '0')} ({r.status})
              </option>
            ))}
          </select>

          {isManager && generations.length > 0 && (
            <select
              value={selectedGenId}
              onChange={(e) => setSelectedGenId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {generations.map((g) => (
                <option key={g.generation_id} value={g.generation_id}>
                  Gen #{g.generation_number} ({g.solver_status})
                </option>
              ))}
            </select>
          )}

          {isManager && (
            <>
              <button
                onClick={() => generateMutation.mutate()}
                disabled={!selectedRosterId || generateMutation.isPending}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {generateMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                Run Solver
              </button>

              <button
                onClick={() => setIsConflictDrawerOpen(true)}
                disabled={!selectedGenId}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium cursor-pointer ${
                  blockingConflicts.length > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                Conflicts ({blockingConflicts.length} blocking)
              </button>

              <button
                onClick={() => publishMutation.mutate()}
                disabled={
                  !selectedGenId ||
                  blockingConflicts.length > 0 ||
                  publishMutation.isPending
                }
                title={
                  blockingConflicts.length > 0
                    ? 'All conflicts must be RESOLVED (not open or ignored) before publishing'
                    : 'Publish roster to Pod Leads and Employees'
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Publish Roster
              </button>
            </>
          )}
        </div>
      </div>

      {/* Publication Gate Banner */}
      {isManager && selectedGenId && blockingConflicts.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
          <div className="flex items-center gap-3 text-sm text-amber-900">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <strong>Publication Locked:</strong> {blockingConflicts.length} conflict(s)
              are still <code>open</code> or <code>ignored</code>. Every conflict must be
              marked <code>resolved</code> before publishing.
            </span>
          </div>
          <button
            onClick={() => setIsConflictDrawerOpen(true)}
            className="text-sm font-semibold text-amber-900 underline cursor-pointer"
          >
            Review Conflicts
          </button>
        </div>
      )}

      {/* Roster Status Summary Card */}
      {activeRoster && (
        <div className="bg-white p-6 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">
              Period: {activeRoster.year}-{String(activeRoster.month).padStart(2, '0')}
            </h2>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${
                activeRoster.status === 'published'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {activeRoster.status}
            </span>
          </div>
          <p className="text-sm text-slate-600">
            Roster ID: <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{activeRoster.roster_id}</code>
          </p>
        </div>
      )}

      {/* Conflict Resolution Drawer */}
      {isConflictDrawerOpen && selectedGenId && (
        <ConflictDrawer
          generationId={selectedGenId}
          conflicts={conflicts}
          onClose={() => setIsConflictDrawerOpen(false)}
        />
      )}
    </div>
  );
}

interface ConflictDrawerProps {
  generationId: string;
  conflicts: RosterConflict[];
  onClose: () => void;
}

function ConflictDrawer({ generationId, conflicts, onClose }: ConflictDrawerProps) {
  const queryClient = useQueryClient();

  const updateConflictMutation = useMutation({
    mutationFn: async ({
      conflictId,
      status,
    }: {
      conflictId: string;
      status: ConflictStatus;
    }) => {
      const { data } = await apiClient.patch(
        `/rosters/generations/${generationId}/conflicts/${conflictId}`,
        { status, notes: `Marked ${status} via Operations Console` }
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['generations', generationId, 'conflicts'],
      });
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="w-full max-w-lg bg-white h-full shadow-xl flex flex-col">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Generation Conflicts</h3>
            <p className="text-xs text-slate-500">
              All conflicts must be Resolved to unlock Publish
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {conflicts.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-sm">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              Zero conflicts in this generation!
            </div>
          ) : (
            conflicts.map((conflict) => (
              <div
                key={conflict.conflict_id}
                className="p-4 rounded-xl border border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    {conflict.conflict_type.replace('_', ' ')}
                  </span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      conflict.status === 'resolved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : conflict.status === 'ignored'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {conflict.status}
                  </span>
                </div>

                <p className="text-sm text-slate-800">{conflict.description}</p>

                {conflict.conflict_date && (
                  <p className="text-xs text-slate-500">Date: {conflict.conflict_date}</p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() =>
                      updateConflictMutation.mutate({
                        conflictId: conflict.conflict_id,
                        status: 'resolved',
                      })
                    }
                    disabled={
                      conflict.status === 'resolved' ||
                      updateConflictMutation.isPending
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
                  >
                    Mark Resolved
                  </button>
                  <button
                    onClick={() =>
                      updateConflictMutation.mutate({
                        conflictId: conflict.conflict_id,
                        status: 'ignored',
                      })
                    }
                    disabled={
                      conflict.status === 'ignored' ||
                      updateConflictMutation.isPending
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Ignore (Blocks Publish)
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}