import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';

type Shift = components['schemas']['ShiftResponse'];
type OperatingDay = components['schemas']['ProcessOperatingDayResponse'];
type StaffingReq = components['schemas']['StaffingRequirementResponse'];
type WeeklyOff = components['schemas']['WeeklyOffPolicyResponse'];
type Workload = components['schemas']['WorkloadPolicyResponse'];
type Process = components['schemas']['ProcessResponse'];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function PoliciesPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'shifts' | 'days' | 'staffing' | 'weekly' | 'workload'>('shifts');

  // Form states
  const [shiftName, setShiftName] = useState('');
  const [shiftType, setShiftType] = useState<'predefined' | 'custom'>('predefined');
  const [startTime, setStartTime] = useState('09:00:00');
  const [endTime, setEndTime] = useState('17:00:00');

  const [procId, setProcId] = useState('');
  const [weekday, setWeekday] = useState(0);

  const [reqProcId, setReqProcId] = useState('');
  const [reqShiftId, setReqShiftId] = useState('');
  const [reqMin, setReqMin] = useState(2);

  const [woName, setWoName] = useState('Standard 2-Day Off');
  const [offDays, setOffDays] = useState(2);
  const [woFrom, setWoFrom] = useState('2026-01-01');

  const [wlName, setWlName] = useState('Standard 40h Week');
  const [maxDays, setMaxDays] = useState(5);
  const [maxDayHrs, setMaxDayHrs] = useState(9);
  const [maxWeekHrs, setMaxWeekHrs] = useState(45);
  const [maxConsec, setMaxConsec] = useState(5);
  const [minRest, setMinRest] = useState(12);
  const [wlFrom, setWlFrom] = useState('2026-01-01');

  const { data: processes = [] } = useQuery({
    queryKey: ['organization', 'processes'],
    queryFn: async () => (await apiClient.get<Process[]>('/organization/processes')).data,
  });
  const { data: shifts = [] } = useQuery({
    queryKey: ['policies', 'shifts'],
    queryFn: async () => (await apiClient.get<Shift[]>('/policies/shifts')).data,
  });
  const { data: opDays = [] } = useQuery({
    queryKey: ['policies', 'operating-days'],
    queryFn: async () => (await apiClient.get<OperatingDay[]>('/policies/operating-days')).data,
  });
  const { data: staffing = [] } = useQuery({
    queryKey: ['policies', 'staffing'],
    queryFn: async () => (await apiClient.get<StaffingReq[]>('/policies/staffing-requirements')).data,
  });
  const { data: weeklyOffs = [] } = useQuery({
    queryKey: ['policies', 'weekly-off'],
    queryFn: async () => (await apiClient.get<WeeklyOff[]>('/policies/weekly-off')).data,
  });
  const { data: workloads = [] } = useQuery({
    queryKey: ['policies', 'workload'],
    queryFn: async () => (await apiClient.get<Workload[]>('/policies/workload')).data,
  });

  const createShift = useMutation({
    mutationFn: async () =>
      apiClient.post('/policies/shifts', {
        shift_name: shiftName.trim(),
        shift_type: shiftType,
        start_time: startTime,
        end_time: endTime,
        is_active: true,
      }),
    onSuccess: () => {
      setShiftName('');
      queryClient.invalidateQueries({ queryKey: ['policies', 'shifts'] });
    },
  });

  const createOpDay = useMutation({
    mutationFn: async () =>
      apiClient.post('/policies/operating-days', {
        process_id: procId || processes[0]?.process_id,
        weekday,
        is_operating: true,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['policies', 'operating-days'] }),
  });

  const createStaffing = useMutation({
    mutationFn: async () =>
      apiClient.post('/policies/staffing-requirements', {
        process_id: reqProcId || processes[0]?.process_id,
        shift_id: reqShiftId || shifts[0]?.shift_id || null,
        scope: 'default',
        minimum_employees: reqMin,
        is_active: true,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['policies', 'staffing'] }),
  });

  const createWeeklyOff = useMutation({
    mutationFn: async () =>
      apiClient.post('/policies/weekly-off', {
        policy_name: woName.trim(),
        off_days_per_week: offDays,
        rotation_cycle_weeks: 1,
        effective_from: woFrom,
        is_active: true,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['policies', 'weekly-off'] }),
  });

  const createWorkload = useMutation({
    mutationFn: async () =>
      apiClient.post('/policies/workload', {
        policy_name: wlName.trim(),
        max_work_days_per_week: maxDays,
        max_hours_per_day: maxDayHrs,
        max_hours_per_week: maxWeekHrs,
        max_consecutive_work_days: maxConsec,
        minimum_rest_hours: minRest,
        effective_from: wlFrom,
        is_active: true,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['policies', 'workload'] }),
  });

  const deleteItem = useMutation({
    mutationFn: async (url: string) => apiClient.delete(url),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['policies'] }),
  });

  const procMap = new Map(processes.map((p) => [p.process_id, p.process_name]));
  const shiftMap = new Map(shifts.map((s) => [s.shift_id, s.shift_name]));

  return (
    <div className="space-y-4">
      {/* Sub-navigation Pills */}
      <div className="flex flex-wrap gap-1.5 bg-[var(--soft)] p-1 rounded-[9px] w-fit">
        {[
          { id: 'shifts', label: `Shifts (${shifts.length})` },
          { id: 'days', label: `Operating days (${opDays.length})` },
          { id: 'staffing', label: `Staffing requirements (${staffing.length})` },
          { id: 'weekly', label: `Weekly-off rules (${weeklyOffs.length})` },
          { id: 'workload', label: `Workload rules (${workloads.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-[7px] font-semibold cursor-pointer border-0 transition-all ${
              tab === t.id
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_0_0_1px_var(--line)]'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Shifts */}
      {tab === 'shifts' && (
        <div className="sr-card space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (shiftName.trim()) createShift.mutate();
            }}
            className="flex flex-wrap gap-2 items-center"
          >
            <input className="sr-input max-w-xs" placeholder="Shift name (e.g. Morning)" value={shiftName} onChange={(e) => setShiftName(e.target.value)} required />
            <select className="sr-input w-36" value={shiftType} onChange={(e) => setShiftType(e.target.value as 'predefined' | 'custom')}>
              <option value="predefined">predefined</option>
              <option value="custom">custom</option>
            </select>
            <input type="time" step="1" className="sr-input w-36" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            <input type="time" step="1" className="sr-input w-36" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            <button type="submit" className="sr-btn sr-btn-pri"><Plus className="w-4 h-4" />Add shift</button>
          </form>
          <table className="sr-table">
            <thead><tr><th>Name</th><th>Type</th><th>Start</th><th>End</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.shift_id}>
                  <td className="font-semibold">{s.shift_name}</td>
                  <td>{s.shift_type}</td>
                  <td className="font-mono text-xs">{s.start_time}</td>
                  <td className="font-mono text-xs">{s.end_time}</td>
                  <td><span className={`sr-pill ${s.is_active ? 'sr-pill-ok' : 'sr-pill-bad'}`}>{s.is_active ? 'active' : 'inactive'}</span></td>
                  <td className="text-right">
                    <button onClick={() => deleteItem.mutate(`/policies/shifts/${s.shift_id}`)} className="sr-btn sr-btn-sm text-[var(--bad)]"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Operating Days */}
      {tab === 'days' && (
        <div className="sr-card space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createOpDay.mutate();
            }}
            className="flex flex-wrap gap-2 items-center"
          >
            <select className="sr-input max-w-xs" value={procId || processes[0]?.process_id || ''} onChange={(e) => setProcId(e.target.value)}>
              {processes.map((p) => <option key={p.process_id} value={p.process_id}>{p.process_name}</option>)}
            </select>
            <select className="sr-input w-36" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d} ({i})</option>)}
            </select>
            <button type="submit" disabled={processes.length === 0} className="sr-btn sr-btn-pri"><Plus className="w-4 h-4" />Add operating day</button>
          </form>
          <table className="sr-table">
            <thead><tr><th>Process</th><th>Weekday</th><th>Operating</th><th></th></tr></thead>
            <tbody>
              {opDays.map((d) => (
                <tr key={d.operating_day_id}>
                  <td className="font-semibold">{procMap.get(d.process_id) || d.process_id}</td>
                  <td>{WEEKDAYS[d.weekday] ?? d.weekday}</td>
                  <td><span className={`sr-pill ${d.is_operating ? 'sr-pill-ok' : 'sr-pill-bad'}`}>{d.is_operating ? 'yes' : 'no'}</span></td>
                  <td className="text-right">
                    <button onClick={() => deleteItem.mutate(`/policies/operating-days/${d.operating_day_id}`)} className="sr-btn sr-btn-sm text-[var(--bad)]"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Staffing Requirements */}
      {tab === 'staffing' && (
        <div className="sr-card space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createStaffing.mutate();
            }}
            className="flex flex-wrap gap-2 items-center"
          >
            <select className="sr-input max-w-xs" value={reqProcId || processes[0]?.process_id || ''} onChange={(e) => setReqProcId(e.target.value)}>
              {processes.map((p) => <option key={p.process_id} value={p.process_id}>{p.process_name}</option>)}
            </select>
            <select className="sr-input max-w-xs" value={reqShiftId || shifts[0]?.shift_id || ''} onChange={(e) => setReqShiftId(e.target.value)}>
              {shifts.map((s) => <option key={s.shift_id} value={s.shift_id}>{s.shift_name}</option>)}
            </select>
            <input type="number" min={1} className="sr-input w-28" value={reqMin} onChange={(e) => setReqMin(Number(e.target.value))} required />
            <button type="submit" disabled={processes.length === 0} className="sr-btn sr-btn-pri"><Plus className="w-4 h-4" />Add rule</button>
          </form>
          <table className="sr-table">
            <thead><tr><th>Process</th><th>Shift</th><th>Scope</th><th>Min Employees</th><th></th></tr></thead>
            <tbody>
              {staffing.map((r) => (
                <tr key={r.requirement_id}>
                  <td className="font-semibold">{procMap.get(r.process_id) || r.process_id}</td>
                  <td>{r.shift_id ? shiftMap.get(r.shift_id) || r.shift_id : 'Any'}</td>
                  <td><span className="sr-pill">{r.scope}</span></td>
                  <td className="font-bold">{r.minimum_employees}</td>
                  <td className="text-right">
                    <button onClick={() => deleteItem.mutate(`/policies/staffing-requirements/${r.requirement_id}`)} className="sr-btn sr-btn-sm text-[var(--bad)]"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Weekly-Off Policies */}
      {tab === 'weekly' && (
        <div className="sr-card space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createWeeklyOff.mutate();
            }}
            className="flex flex-wrap gap-2 items-center"
          >
            <input className="sr-input max-w-xs" value={woName} onChange={(e) => setWoName(e.target.value)} required />
            <input type="number" min={1} max={4} className="sr-input w-24" value={offDays} onChange={(e) => setOffDays(Number(e.target.value))} required />
            <input type="date" className="sr-input w-40" value={woFrom} onChange={(e) => setWoFrom(e.target.value)} required />
            <button type="submit" className="sr-btn sr-btn-pri"><Plus className="w-4 h-4" />Add policy</button>
          </form>
          <table className="sr-table">
            <thead><tr><th>Policy</th><th>Off Days / Week</th><th>Effective From</th><th></th></tr></thead>
            <tbody>
              {weeklyOffs.map((w) => (
                <tr key={w.policy_id}>
                  <td className="font-semibold">{w.policy_name}</td>
                  <td>{w.off_days_per_week} days</td>
                  <td>{w.effective_from}</td>
                  <td className="text-right">
                    <button onClick={() => deleteItem.mutate(`/policies/weekly-off/${w.policy_id}`)} className="sr-btn sr-btn-sm text-[var(--bad)]"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 5: Workload Policies */}
      {tab === 'workload' && (
        <div className="sr-card space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createWorkload.mutate();
            }}
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-end"
          >
            <div className="col-span-2">
              <label className="block text-xs mb-1">Policy Name</label>
              <input className="sr-input" value={wlName} onChange={(e) => setWlName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs mb-1">Max Days/Wk</label>
              <input type="number" className="sr-input" value={maxDays} onChange={(e) => setMaxDays(Number(e.target.value))} required />
            </div>
            <div>
              <label className="block text-xs mb-1">Max Hrs/Day</label>
              <input type="number" className="sr-input" value={maxDayHrs} onChange={(e) => setMaxDayHrs(Number(e.target.value))} required />
            </div>
            <div>
              <label className="block text-xs mb-1">Max Hrs/Wk</label>
              <input type="number" className="sr-input" value={maxWeekHrs} onChange={(e) => setMaxWeekHrs(Number(e.target.value))} required />
            </div>
            <div>
              <label className="block text-xs mb-1">Max Consec / Rest</label>
              <div className="flex gap-1">
                <input type="number" className="sr-input" value={maxConsec} onChange={(e) => setMaxConsec(Number(e.target.value))} title="Max consecutive days" required />
                <input type="number" className="sr-input" value={minRest} onChange={(e) => setMinRest(Number(e.target.value))} title="Min rest hours" required />
              </div>
            </div>
            <div className="flex gap-1">
              <input type="date" className="sr-input" value={wlFrom} onChange={(e) => setWlFrom(e.target.value)} required />
              <button type="submit" className="sr-btn sr-btn-pri shrink-0"><Plus className="w-4 h-4" /></button>
            </div>
          </form>
          <table className="sr-table">
            <thead><tr><th>Policy</th><th>Days/Wk</th><th>Hrs/Day</th><th>Hrs/Wk</th><th>Consec</th><th>Min Rest</th><th></th></tr></thead>
            <tbody>
              {workloads.map((w) => (
                <tr key={w.policy_id}>
                  <td className="font-semibold">{w.policy_name}</td>
                  <td>{w.max_work_days_per_week}</td>
                  <td>{w.max_hours_per_day}h</td>
                  <td>{w.max_hours_per_week}h</td>
                  <td>{w.max_consecutive_work_days}d</td>
                  <td>{w.minimum_rest_hours}h</td>
                  <td className="text-right">
                    <button onClick={() => deleteItem.mutate(`/policies/workload/${w.policy_id}`)} className="sr-btn sr-btn-sm text-[var(--bad)]"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}