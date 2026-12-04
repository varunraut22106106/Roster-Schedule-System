import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { History, CheckCircle2, EyeOff } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useActiveRoster } from '../roster/useActiveRoster';
import type { components } from '../../api/schema';

type Conflict = components['schemas']['RosterConflictResponse'];
type ConflictHistory = components['schemas']['RosterConflictHistoryResponse'];
type ConflictStatus = components['schemas']['ConflictStatus'];

const STATUS_PILL: Record<ConflictStatus, string> = {
  open: 'sr-pill-bad',
  ignored: 'sr-pill-warn',
  resolved: 'sr-pill-ok',
};

export function ConflictsPage() {
  const queryClient = useQueryClient();
  const { rosters, selectedRosterId, setSelectedRosterId, generations, selectedGenId, setSelectedGenId } =
    useActiveRoster();

  const [filter, setFilter] = useState<'all' | ConflictStatus>('all');
  const [historyConflictId, setHistoryConflictId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const { data: conflicts = [], isLoading } = useQuery({
    queryKey: ['conflicts', selectedGenId],
    queryFn: async () =>
      (
        await apiClient.get<Conflict[]>(
          `/rosters/generations/${selectedGenId}/conflicts`
        )
      ).data,
    enabled: Boolean(selectedGenId),
  });

  const { data: history = [], isLoading: loadingHistory } = useQuery({
    queryKey: ['conflicts', selectedGenId, historyConflictId, 'history'],
    queryFn: async () =>
      (
        await apiClient.get<ConflictHistory[]>(
          `/rosters/generations/${selectedGenId}/conflicts/${historyConflictId}/history`
        )
      ).data,
    enabled: Boolean(selectedGenId && historyConflictId),
  });

  const updateConflict = useMutation({
    mutationFn: async ({
      conflictId,
      status,
    }: {
      conflictId: string;
      status: ConflictStatus;
    }) =>
      apiClient.patch(
        `/rosters/generations/${selectedGenId}/conflicts/${conflictId}`,
        {
          status,
          notes: notes.trim() || null,
        }
      ),
    onSuccess: () => {
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['conflicts', selectedGenId] });
    },
  });

  const filtered = conflicts.filter((c) => filter === 'all' || c.status === filter);

  return (
    <div className="space-y-4">
      {/* Top Filter & Generation Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="sr-input w-44"
          value={selectedRosterId}
          onChange={(e) => setSelectedRosterId(e.target.value)}
        >
          {rosters.map((r) => (
            <option key={r.roster_id} value={r.roster_id}>
              {r.year}-{String(r.month).padStart(2, '0')} ({r.status})
            </option>
          ))}
        </select>

        <select
          className="sr-input w-44"
          value={selectedGenId}
          onChange={(e) => setSelectedGenId(e.target.value)}
        >
          {generations.map((g) => (
            <option key={g.generation_id} value={g.generation_id}>
              Gen #{g.generation_number} ({g.solver_status})
            </option>
          ))}
        </select>

        <div className="flex gap-1.5 ml-auto flex-wrap">
          {(['all', 'open', 'ignored', 'resolved'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`sr-btn sr-btn-sm capitalize ${filter === f ? 'sr-btn-pri' : ''}`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Resolution Note Input */}
      <div className="sr-card flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--muted)]">
          Resolution note (optional):
        </span>
        <input
          className="sr-input flex-1 min-w-[220px]"
          placeholder="Add context before resolving or ignoring a conflict..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {/* Conflicts Table */}
      <div className="sr-card overflow-x-auto">
        <table className="sr-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Date</th>
              <th>Description</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {!selectedGenId ? (
              <tr>
                <td colSpan={5} className="text-[var(--muted)]">
                  Select a roster generation to inspect conflicts.
                </td>
              </tr>
            ) : isLoading ? (
              <tr>
                <td colSpan={5} className="text-[var(--muted)]">
                  Loading conflicts...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-[var(--muted)]">
                  No conflicts with this status.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.conflict_id}>
                  <td className="font-mono text-xs">{c.conflict_type}</td>
                  <td className="font-mono text-xs">{c.conflict_date || '—'}</td>
                  <td className="max-w-md whitespace-normal">{c.description}</td>
                  <td>
                    <span className={`sr-pill ${STATUS_PILL[c.status]}`}>
                      {c.status}
                    </span>
                  </td>
                  <td className="text-right space-x-1.5">
                    {c.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={updateConflict.isPending}
                        onClick={() =>
                          updateConflict.mutate({
                            conflictId: c.conflict_id,
                            status: 'resolved',
                          })
                        }
                        className="sr-btn sr-btn-sm sr-btn-pri"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark resolved
                      </button>
                    )}
                    {c.status === 'open' && (
                      <button
                        type="button"
                        disabled={updateConflict.isPending}
                        onClick={() =>
                          updateConflict.mutate({
                            conflictId: c.conflict_id,
                            status: 'ignored',
                          })
                        }
                        className="sr-btn sr-btn-sm"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        Ignore
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setHistoryConflictId((prev) =>
                          prev === c.conflict_id ? null : c.conflict_id
                        )
                      }
                      className="sr-btn sr-btn-sm"
                    >
                      <History className="w-3.5 h-3.5" />
                      History
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Conflict Audit History Panel */}
      {historyConflictId && (
        <div className="sr-card space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold m-0">Conflict Status History</h3>
            <button
              type="button"
              onClick={() => setHistoryConflictId(null)}
              className="sr-btn sr-btn-sm"
            >
              Close
            </button>
          </div>
          {loadingHistory ? (
            <p className="text-xs text-[var(--muted)]">Loading history...</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No status transitions recorded.</p>
          ) : (
            <ul className="space-y-1.5 text-xs m-0 pl-4">
              {history.map((h) => (
                <li key={h.history_id}>
                  <span className="font-semibold">
                    {h.previous_status || 'created'} → {h.new_status}
                  </span>{' '}
                  <span className="text-[var(--muted)]">
                    ({new Date(h.changed_at).toLocaleString()})
                  </span>
                  {h.notes && <span> — {h.notes}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="text-xs text-[var(--muted)]">
        Ignored conflicts still block publishing unless explicitly overridden.
      </p>
    </div>
  );
}