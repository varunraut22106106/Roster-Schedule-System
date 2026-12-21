import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';

type Brand = components['schemas']['BrandResponse'];
type Process = components['schemas']['ProcessResponse'];

interface Pod {
  pod_id: string;
  pod_name: string;
  pod_lead_id?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export function OrganizationPage() {
  const queryClient = useQueryClient();
  const [brandName, setBrandName] = useState('');
  const [processName, setProcessName] = useState('');
  const [selectedBrandId, setSelectedBrandId] = useState('');

  const { data: brands = [], isLoading: loadingBrands } = useQuery({
    queryKey: ['organization', 'brands'],
    queryFn: async () => (await apiClient.get<Brand[]>('/organization/brands')).data,
  });

  const { data: pods = [], isLoading: loadingPods } = useQuery({
    queryKey: ['organization', 'pods'],
    queryFn: async () => (await apiClient.get<Pod[]>('/organization/pod')).data,
  });

  const { data: processes = [], isLoading: loadingProcesses } = useQuery({
    queryKey: ['organization', 'processes'],
    queryFn: async () => (await apiClient.get<Process[]>('/organization/processes')).data,
  });

  const createBrand = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/organization/brands', {
          brand_name: brandName.trim(),
          is_active: true,
        })
      ).data,
    onSuccess: () => {
      setBrandName('');
      queryClient.invalidateQueries({ queryKey: ['organization', 'brands'] });
    },
  });

  const toggleBrand = useMutation({
    mutationFn: async (b: Brand) =>
      (
        await apiClient.patch(`/organization/brands/${b.brand_id}`, {
          is_active: !b.is_active,
        })
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['organization', 'brands'] }),
  });

  const deleteBrand = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/organization/brands/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['organization', 'brands'] }),
  });

  const createProcess = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/organization/processes', {
          brand_id: selectedBrandId || brands[0]?.brand_id,
          process_name: processName.trim(),
          is_active: true,
        })
      ).data,
    onSuccess: () => {
      setProcessName('');
      queryClient.invalidateQueries({ queryKey: ['organization', 'processes'] });
    },
  });

  const deleteProcess = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/organization/processes/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['organization', 'processes'] }),
  });

  const brandMap = new Map(brands.map((b) => [b.brand_id, b.brand_name]));


  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
      {/* Left Box: Brands on top, Pods below */}
      <div className="sr-card lg:col-span-1 space-y-5">
        {/* Brands Section */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-bold m-0">Brands ({brands.length})</h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (brandName.trim()) createBrand.mutate();
            }}
            className="flex gap-2 mb-4"
          >
            <input
              className="sr-input flex-1"
              placeholder="New brand name..."
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={createBrand.isPending}
              className="sr-btn sr-btn-pri shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="sr-table w-full">
              <thead>
                <tr>
                  <th>Brand</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {loadingBrands ? (
                  <tr>
                    <td colSpan={3} className="text-[var(--muted)]">
                      Loading...
                    </td>
                  </tr>
                ) : brands.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-[var(--muted)]">
                      No brands configured.
                    </td>
                  </tr>
                ) : (
                  brands.map((b) => (
                    <tr key={b.brand_id}>
                      <td className="font-semibold">{b.brand_name}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleBrand.mutate(b)}
                          className={`sr-pill cursor-pointer border-0 ${
                            b.is_active ? 'sr-pill-ok' : 'sr-pill-bad'
                          }`}
                        >
                          {b.is_active ? 'active' : 'inactive'}
                        </button>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => deleteBrand.mutate(b.brand_id)}
                          className="sr-btn sr-btn-sm text-[var(--bad)]"
                          aria-label="Delete brand"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pods Section (nested below Brands) */}
        <div className="rounded-xl border border-[var(--line)] p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[15px] font-bold m-0">Pods ({pods.length})</h3>
          </div>

          

          <div className="overflow-x-auto">
            <table className="sr-table w-full">
              <thead>
                <tr>
                  <th>Pod Name</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {loadingPods ? (
                  <tr>
                    <td colSpan={2} className="text-[var(--muted)]">
                      Loading...
                    </td>
                  </tr>
                ) : pods.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="text-[var(--muted)]">
                      No pods found.
                    </td>
                  </tr>
                ) : (
                  pods.map((pod) => (
                    <tr key={pod.pod_id}>
                      <td className="font-semibold">{pod.pod_name}</td>
                      <td className="text-right">
                        <span
                          className={`sr-pill ${
                            pod.is_active !== false ? 'sr-pill-ok' : 'sr-pill-bad'
                          }`}
                        >
                          {pod.is_active !== false ? 'active' : 'inactive'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right Box: Wider Processes Card (no horizontal scroll needed) */}
      <div className="sr-card lg:col-span-2">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[15px] font-bold m-0">Processes ({processes.length})</h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (processName.trim() && (selectedBrandId || brands[0]?.brand_id)) {
              createProcess.mutate();
            }
          }}
          className="flex flex-wrap sm:flex-nowrap gap-2 mb-4"
        >
          <select
            className="sr-input sm:!w-52 shrink-0"
            value={selectedBrandId || brands[0]?.brand_id || ''}
            onChange={(e) => setSelectedBrandId(e.target.value)}
            required
          >
            {brands.map((b) => (
              <option key={b.brand_id} value={b.brand_id}>
                {b.brand_name}
              </option>
            ))}
          </select>
          <input
            className="sr-input flex-1 min-w-[200px]"
            placeholder="New process name..."
            value={processName}
            onChange={(e) => setProcessName(e.target.value)}
            required
          />
          <button
            type="submit"
            disabled={createProcess.isPending || brands.length === 0}
            className="sr-btn sr-btn-pri shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="sr-table w-full">
            <thead>
              <tr>
                <th>Process</th>
                <th>Brand</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loadingProcesses ? (
                <tr>
                  <td colSpan={4} className="text-[var(--muted)]">
                    Loading...
                  </td>
                </tr>
              ) : processes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-[var(--muted)]">
                    No processes configured.
                  </td>
                </tr>
              ) : (
                processes.map((p) => (
                  <tr key={p.process_id}>
                    <td className="font-semibold">{p.process_name}</td>
                    <td className="text-[var(--muted)]">
                      {brandMap.get(p.brand_id) || p.brand_id.slice(0, 8)}
                    </td>
                    <td>
                      <span
                        className={`sr-pill ${
                          p.is_active ? 'sr-pill-ok' : 'sr-pill-bad'
                        }`}
                      >
                        {p.is_active ? 'active' : 'inactive'}
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => deleteProcess.mutate(p.process_id)}
                        className="sr-btn sr-btn-sm text-[var(--bad)]"
                        aria-label="Delete process"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}