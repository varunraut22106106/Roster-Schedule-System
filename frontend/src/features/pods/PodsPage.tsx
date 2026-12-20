import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Pencil, Trash2, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';

type Employee = components['schemas']['EmployeeResponse'];

interface PodDetailed {
  pod_id: string;
  pod_name: string;
  pod_lead_id: string | null;
  pod_lead_name: string | null;
  pod_lead_emp_code: string | null;
  is_active: boolean;
  created_at: string;
}

export function PodsPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form state
  const [newPodName, setNewPodName] = useState('');
  const [newPodLeadId, setNewPodLeadId] = useState('');

  // Edit modal state
  const [editingPod, setEditingPod] = useState<PodDetailed | null>(null);
  const [editPodName, setEditPodName] = useState('');
  const [editPodLeadId, setEditPodLeadId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // 1. Fetch detailed pod list (GET /organization/pod-list)
  const { data: pods = [], isLoading } = useQuery({
    queryKey: ['organization', 'pod-list'],
    queryFn: async () =>
      (await apiClient.get<PodDetailed[]>('/organization/pod-list')).data,
  });

  // 2. Fetch employees for Pod Lead dropdown
  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await apiClient.get<Employee[]>('/employees')).data,
  });

  const invalidatePods = () => {
    queryClient.invalidateQueries({ queryKey: ['organization', 'pod-list'] });
    queryClient.invalidateQueries({ queryKey: ['organization', 'pods'] });
  };

  // 3. Create pod (POST /organization/pod)
  const createPod = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/organization/pod', {
          pod_name: newPodName.trim(),
          pod_lead_id: newPodLeadId || null,
          is_active: true,
        })
      ).data,
    onSuccess: () => {
      setNewPodName('');
      setNewPodLeadId('');
      setErrorMsg(null);
      setShowCreateForm(false);
      invalidatePods();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to create pod.';
      setErrorMsg(detail);
    },
  });

  // 4. Update pod (PATCH /organization/pod/{pod_id})
  const updatePod = useMutation({
    mutationFn: async () => {
      if (!editingPod) return;
      return (
        await apiClient.patch(`/organization/pod/${editingPod.pod_id}`, {
          pod_name: editPodName.trim(),
          pod_lead_id: editPodLeadId || null,
        })
      ).data;
    },
    onSuccess: () => {
      setEditingPod(null);
      setEditError(null);
      invalidatePods();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to update pod.';
      setEditError(detail);
    },
  });

  // 5. Deactivate pod (DELETE /organization/pod/{pod_id})
  const deactivatePod = useMutation({
    mutationFn: async (podId: string) =>
      apiClient.delete(`/organization/pod/${podId}`),
    onSuccess: () => invalidatePods(),
  });

  const filtered = pods.filter(
    (p) =>
      p.pod_name.toLowerCase().includes(search.toLowerCase()) ||
      (p.pod_lead_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (p.pod_lead_emp_code || '').toLowerCase().includes(search.toLowerCase())
  );

  const openEditModal = (pod: PodDetailed) => {
    setEditingPod(pod);
    setEditPodName(pod.pod_name);
    setEditPodLeadId(pod.pod_lead_id || '');
    setEditError(null);
  };

  return (
    <div className="space-y-4">
      {/* Top Search & Action Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-2.5" />
          <input
            className="sr-input pl-9"
            placeholder="Search by pod name or lead..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowCreateForm((prev) => !prev);
          }}
          className="sr-btn sr-btn-pri ml-auto"
        >
          <Plus className="w-4 h-4" />
          Add pod
        </button>
      </div>

      {/* Create Pod Form */}
      {showCreateForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newPodName.trim()) return;
            createPod.mutate();
          }}
          className="sr-card space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold mb-1">Pod Name</label>
              <input
                className="sr-input"
                placeholder="e.g. Pod Alpha"
                value={newPodName}
                onChange={(e) => setNewPodName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Pod Lead (Optional)
              </label>
              <select
                className="sr-input"
                value={newPodLeadId}
                onChange={(e) => setNewPodLeadId(e.target.value)}
              >
                <option value="">No lead assigned</option>
                {employees.map((emp) => (
                  <option key={emp.employee_id} value={emp.employee_id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={createPod.isPending}
                className="sr-btn sr-btn-pri"
              >
                {createPod.isPending ? 'Saving...' : 'Save pod'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="sr-btn"
              >
                Cancel
              </button>
            </div>
          </div>
          {errorMsg && (
            <p className="text-xs text-[var(--bad)] m-0">{errorMsg}</p>
          )}
        </form>
      )}

      {/* Pods Table */}
      <div className="sr-card overflow-x-auto">
        <table className="sr-table">
          <thead>
            <tr>
              <th>Pod Name</th>
              <th>Pod Lead</th>
              <th>Lead Code</th>
              <th>Status</th>
              <th>Created</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="text-[var(--muted)]">
                  Loading pods...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-[var(--muted)]">
                  No pods found.
                </td>
              </tr>
            ) : (
              filtered.map((pod) => (
                <tr key={pod.pod_id}>
                  <td className="font-semibold">{pod.pod_name}</td>
                  <td>
                    {pod.pod_lead_name || (
                      <span className="text-[var(--muted)]">Unassigned</span>
                    )}
                  </td>
                  <td className="font-mono text-xs text-[var(--muted)]">
                    {pod.pod_lead_emp_code || '—'}
                  </td>
                  <td>
                    <span
                      className={`sr-pill ${
                        pod.is_active ? 'sr-pill-ok' : 'sr-pill-bad'
                      }`}
                    >
                      {pod.is_active ? 'active' : 'inactive'}
                    </span>
                  </td>
                  <td className="text-xs text-[var(--muted)]">
                    {new Date(pod.created_at).toLocaleDateString()}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(pod)}
                        className="sr-btn sr-btn-sm"
                        aria-label="Edit pod"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {pod.is_active && (
                        <button
                          type="button"
                          disabled={deactivatePod.isPending}
                          onClick={() => deactivatePod.mutate(pod.pod_id)}
                          className="sr-btn sr-btn-sm text-[var(--bad)]"
                          aria-label="Deactivate pod"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Pod Modal */}
      {editingPod && (
        <div className="fixed inset-0 bg-black/30 z-40 grid place-items-center p-4">
          <div className="sr-card w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold m-0">Edit Pod</h3>
              <button
                type="button"
                onClick={() => setEditingPod(null)}
                className="sr-btn sr-btn-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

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
              <label className="block text-xs font-semibold mb-1">Pod Name</label>
              <input
                className="sr-input"
                value={editPodName}
                onChange={(e) => setEditPodName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Pod Lead</label>
              <select
                className="sr-input"
                value={editPodLeadId}
                onChange={(e) => setEditPodLeadId(e.target.value)}
              >
                <option value="">No lead assigned</option>
                {employees.map((emp) => (
                  <option key={emp.employee_id} value={emp.employee_id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={updatePod.isPending || !editPodName.trim()}
                onClick={() => updatePod.mutate()}
                className="sr-btn sr-btn-pri"
              >
                {updatePod.isPending ? 'Saving...' : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditingPod(null)}
                className="sr-btn ml-auto"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}