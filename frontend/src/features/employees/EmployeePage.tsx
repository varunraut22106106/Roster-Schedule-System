import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2, Link2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';

type Employee = components['schemas']['EmployeeResponse'];
type Process = components['schemas']['ProcessResponse'];
type Assignment = components['schemas']['EmployeeAssignmentResponse'];

interface Pod {
  pod_id: string;
  pod_name: string;
  pod_lead_id?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export function EmployeesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Create Employee Form
  const [empCode, setEmpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [podId, setPodId] = useState('');
  const [joinedAt, setJoinedAt] = useState('2026-12-01');

  // Assign Process Form
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignProcId, setAssignProcId] = useState('');
  const [assignStart, setAssignStart] = useState('2026-12-01');

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await apiClient.get<Employee[]>('/employees')).data,
  });

  const { data: processes = [] } = useQuery({
    queryKey: ['organization', 'processes'],
    queryFn: async () => (await apiClient.get<Process[]>('/organization/processes')).data,
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['employees', 'assignments'],
    queryFn: async () => (await apiClient.get<Assignment[]>('/employees/assignments')).data,
  });

  const { data: pods = [] } = useQuery({
  queryKey: ['organization', 'pods'],
  queryFn: async () => (await apiClient.get<Pod[]>('/organization/pod')).data,
});

const podMap = new Map(pods.map((p) => [p.pod_id, p.pod_name]));

  const createEmployee = useMutation({
  mutationFn: async () =>
    (
      await apiClient.post('/employees', {
        employee_code: empCode.trim(),
        full_name: fullName.trim(),
        email: email.trim(),
        pod_id: podId || pods[0]?.pod_id,
        joined_at: joinedAt,
        status: 'active',
      })
    ).data,
  onSuccess: () => {
    setEmpCode('');
    setFullName('');
    setEmail('');
    setShowForm(false);
    queryClient.invalidateQueries({ queryKey: ['employees'] });
  },
});

  const toggleStatus = useMutation({
    mutationFn: async (emp: Employee) =>
      (
        await apiClient.patch(`/employees/${emp.employee_id}`, {
          status: emp.status === 'active' ? 'inactive' : 'active',
        })
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  });

  const createAssignment = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/employees/assignments', {
          employee_id: assignEmpId || employees[0]?.employee_id,
          process_id: assignProcId || processes[0]?.process_id,
          start_date: assignStart,
          status: 'active',
        })
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees', 'assignments'] }),
  });

  const deleteAssignment = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/employees/assignments/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees', 'assignments'] }),
  });

  const existingPods = Array.from(new Set(employees.map((e) => e.pod_id)));
  const procMap = new Map(processes.map((p) => [p.process_id, p.process_name]));
  const filtered = employees.filter(
    (e) =>
      e.full_name.toLowerCase().includes(search.toLowerCase()) ||
      e.employee_code.toLowerCase().includes(search.toLowerCase()) ||
      e.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {/* Top Search & Action Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-2.5" />
          <input
            className="sr-input pl-9"
            placeholder="Search by name, code, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="sr-btn sr-btn-pri ml-auto"
        >
          <Plus className="w-4 h-4" />
          Add employee
        </button>
      </div>

      {/* Create Employee Form */}
      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createEmployee.mutate();
          }}
          className="sr-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Employee Code</label>
            <input className="sr-input" placeholder="EMP-105" value={empCode} onChange={(e) => setEmpCode(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input className="sr-input" placeholder="Aarav Shah" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input type="email" className="sr-input" placeholder="aarav@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Pod Name</label>
            <div className="flex gap-1.5">
             <div>
  <label className="block text-xs font-semibold mb-1">Pod</label>
              <select
                className="sr-input"
                value={podId || pods[0]?.pod_id || ''}
                onChange={(e) => setPodId(e.target.value)}
                required
              >
                {pods.length === 0 ? (
                  <option value="">No pods available</option>
                ) : (
                  pods.map((pod) => (
                    <option key={pod.pod_id} value={pod.pod_id}>
                      {pod.pod_name}
                    </option>
                  ))
                )}
              </select>
            </div>
              <button
                type="button"
                onClick={() => setPodId(crypto.randomUUID())}
                className="sr-btn sr-btn-sm shrink-0"
                title="Generate new Pod UUID"
              >
                New UUID
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Joined Date</label>
            <input type="date" className="sr-input" value={joinedAt} onChange={(e) => setJoinedAt(e.target.value)} required />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={createEmployee.isPending} className="sr-btn sr-btn-pri">
              Save employee
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="sr-btn">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Employees Table */}
      <div className="sr-card overflow-x-auto">
        <table className="sr-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Email</th>
              <th>Pod </th>
              <th>Processes</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} className="text-[var(--muted)]">Loading employees...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="text-[var(--muted)]">No employees found.</td></tr>
            ) : (
              filtered.map((emp) => {
                const empProcs = assignments.filter((a) => a.employee_id === emp.employee_id);
                return (
                  <tr key={emp.employee_id}>
                    <td className="font-mono text-xs">{emp.employee_code}</td>
                    <td className="font-semibold">{emp.full_name}</td>
                    <td className="text-[var(--muted)]">{emp.email}</td>
                    <td className="font-mono text-xs text-[var(--muted)]">{emp.pod_id.slice(0, 8)}…</td>
                    <td className="font-medium">
                      {podMap.get(emp.pod_id) || `${emp.pod_id.slice(0, 8)}…`}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {empProcs.length === 0 ? (
                          <span className="text-xs text-[var(--muted)]">Unassigned</span>
                        ) : (
                          empProcs.map((a) => (
                            <span key={a.assignment_id} className="sr-pill inline-flex items-center gap-1">
                              {procMap.get(a.process_id) || a.process_id.slice(0, 6)}
                              <button
                                type="button"
                                onClick={() => deleteAssignment.mutate(a.assignment_id)}
                                className="hover:text-[var(--bad)] cursor-pointer border-0 bg-transparent p-0 ml-1"
                                title="Remove process"
                              >
                                ×
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => toggleStatus.mutate(emp)}
                        className={`sr-pill cursor-pointer border-0 ${emp.status === 'active' ? 'sr-pill-ok' : 'sr-pill-bad'}`}
                      >
                        {emp.status}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Assign Employee to Process Bar */}
      <div className="sr-card">
        <h3 className="text-[14px] font-bold mb-3 flex items-center gap-1.5">
          <Link2 className="w-4 h-4" />
          Assign Employee to Process
        </h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAssignment.mutate();
          }}
          className="flex flex-wrap gap-2 items-center"
        >
          <select
            className="sr-input max-w-xs"
            value={assignEmpId || employees[0]?.employee_id || ''}
            onChange={(e) => setAssignEmpId(e.target.value)}
          >
            {employees.map((e) => (
              <option key={e.employee_id} value={e.employee_id}>
                {e.full_name} ({e.employee_code})
              </option>
            ))}
          </select>
          <select
            className="sr-input max-w-xs"
            value={assignProcId || processes[0]?.process_id || ''}
            onChange={(e) => setAssignProcId(e.target.value)}
          >
            {processes.map((p) => (
              <option key={p.process_id} value={p.process_id}>
                {p.process_name}
              </option>
            ))}
          </select>
          <input
            type="date"
            className="sr-input w-40"
            value={assignStart}
            onChange={(e) => setAssignStart(e.target.value)}
          />
          <button
            type="submit"
            disabled={createAssignment.isPending || employees.length === 0 || processes.length === 0}
            className="sr-btn sr-btn-pri"
          >
            Assign
          </button>
        </form>
      </div>
    </div>
  );
}