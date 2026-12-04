import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';

type Restriction = components['schemas']['AvailabilityRestrictionResponse'];
type Holiday = components['schemas']['PublicHolidayResponse'];
type Employee = components['schemas']['EmployeeResponse'];
type Brand = components['schemas']['BrandResponse'];

export function AvailabilityPage() {
  const queryClient = useQueryClient();

  // Restriction state
  const [empId, setEmpId] = useState('');
  const [resType, setResType] = useState<'full_day' | 'time_slot'>('full_day');
  const [resDate, setResDate] = useState('2026-12-15');
  const [reason, setReason] = useState('');

  // Holiday state
  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState('2026-12-25');
  const [scope, setScope] = useState<'organization' | 'brand'>('organization');
  const [brandId, setBrandId] = useState('');

  const { data: restrictions = [] } = useQuery({
    queryKey: ['availability', 'restrictions'],
    queryFn: async () => (await apiClient.get<Restriction[]>('/availability/restrictions')).data,
  });

  const { data: holidays = [] } = useQuery({
    queryKey: ['availability', 'holidays'],
    queryFn: async () => (await apiClient.get<Holiday[]>('/availability/holidays')).data,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await apiClient.get<Employee[]>('/employees')).data,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['organization', 'brands'],
    queryFn: async () => (await apiClient.get<Brand[]>('/organization/brands')).data,
  });

  const createRestriction = useMutation({
    mutationFn: async () =>
      apiClient.post('/availability/restrictions', {
        employee_id: empId || employees[0]?.employee_id,
        restriction_type: resType,
        restriction_date: resDate,
        reason: reason.trim() || null,
        is_active: true,
      }),
    onSuccess: () => {
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['availability', 'restrictions'] });
    },
  });

  const deleteRestriction = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/availability/restrictions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['availability', 'restrictions'] }),
  });

  const createHoliday = useMutation({
    mutationFn: async () =>
      apiClient.post('/availability/holidays', {
        holiday_name: holidayName.trim(),
        holiday_date: holidayDate,
        scope,
        brand_id: scope === 'brand' ? brandId || brands[0]?.brand_id : null,
        is_active: true,
      }),
    onSuccess: () => {
      setHolidayName('');
      queryClient.invalidateQueries({ queryKey: ['availability', 'holidays'] });
    },
  });

  const deleteHoliday = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/availability/holidays/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['availability', 'holidays'] }),
  });

  const empMap = new Map(employees.map((e) => [e.employee_id, e.full_name]));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Availability Restrictions */}
      <div className="sr-card space-y-4">
        <h2 className="text-[15px] font-bold m-0">Availability Restrictions ({restrictions.length})</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRestriction.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          <select className="sr-input" value={empId || employees[0]?.employee_id || ''} onChange={(e) => setEmpId(e.target.value)}>
            {employees.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.full_name}</option>)}
          </select>
          <select className="sr-input" value={resType} onChange={(e) => setResType(e.target.value as 'full_day' | 'time_slot')}>
            <option value="full_day">full_day</option>
            <option value="time_slot">time_slot</option>
          </select>
          <input type="date" className="sr-input" value={resDate} onChange={(e) => setResDate(e.target.value)} required />
          <div className="flex gap-2">
            <input className="sr-input" placeholder="Reason..." value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="submit" disabled={employees.length === 0} className="sr-btn sr-btn-pri shrink-0">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="sr-table">
            <thead><tr><th>Employee</th><th>Date</th><th>Type</th><th></th></tr></thead>
            <tbody>
              {restrictions.map((r) => (
                <tr key={r.restriction_id}>
                  <td className="font-semibold">{empMap.get(r.employee_id) || r.employee_id.slice(0, 8)}</td>
                  <td>{r.restriction_date}</td>
                  <td><span className="sr-pill">{r.restriction_type}</span></td>
                  <td className="text-right">
                    <button onClick={() => deleteRestriction.mutate(r.restriction_id)} className="sr-btn sr-btn-sm text-[var(--bad)]">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Public Holidays */}
      <div className="sr-card space-y-4">
        <h2 className="text-[15px] font-bold m-0">Public Holidays ({holidays.length})</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (holidayName.trim()) createHoliday.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          <input className="sr-input" placeholder="Holiday name..." value={holidayName} onChange={(e) => setHolidayName(e.target.value)} required />
          <input type="date" className="sr-input" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} required />
          <select className="sr-input" value={scope} onChange={(e) => setScope(e.target.value as 'organization' | 'brand')}>
            <option value="organization">organization</option>
            <option value="brand">brand</option>
          </select>
          <div className="flex gap-2">
            {scope === 'brand' && (
              <select className="sr-input" value={brandId || brands[0]?.brand_id || ''} onChange={(e) => setBrandId(e.target.value)}>
                {brands.map((b) => <option key={b.brand_id} value={b.brand_id}>{b.brand_name}</option>)}
              </select>
            )}
            <button type="submit" className="sr-btn sr-btn-pri ml-auto shrink-0">
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="sr-table">
            <thead><tr><th>Holiday</th><th>Date</th><th>Scope</th><th></th></tr></thead>
            <tbody>
              {holidays.map((h) => (
                <tr key={h.holiday_id}>
                  <td className="font-semibold">{h.holiday_name}</td>
                  <td>{h.holiday_date}</td>
                  <td><span className="sr-pill">{h.scope}</span></td>
                  <td className="text-right">
                    <button onClick={() => deleteHoliday.mutate(h.holiday_id)} className="sr-btn sr-btn-sm text-[var(--bad)]">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}