import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import type { components } from '../../api/schema';

type Roster = components['schemas']['RosterResponse'];
type Generation = components['schemas']['RosterGenerationResponse'];

export function useActiveRoster() {
  const [selectedRosterId, setSelectedRosterId] = useState<string>('');
  const [selectedGenId, setSelectedGenId] = useState<string>('');

  const { data: rosters = [], isLoading: loadingRosters } = useQuery({
    queryKey: ['rosters'],
    queryFn: async () => (await apiClient.get<Roster[]>('/rosters')).data,
  });

  useEffect(() => {
    if (rosters.length > 0 && !rosters.some((r) => r.roster_id === selectedRosterId)) {
      const published = rosters.find((r) => r.status === 'published');
      setSelectedRosterId((published || rosters[0]).roster_id);
    }
  }, [rosters, selectedRosterId]);

  const activeRoster = rosters.find((r) => r.roster_id === selectedRosterId) || null;

  const { data: generations = [], isLoading: loadingGenerations } = useQuery({
    queryKey: ['rosters', selectedRosterId, 'generations'],
    queryFn: async () =>
      (await apiClient.get<Generation[]>(`/rosters/${selectedRosterId}/generations`)).data,
    enabled: Boolean(selectedRosterId),
  });

  useEffect(() => {
    if (generations.length === 0) {
      setSelectedGenId('');
      return;
    }
    if (!generations.some((g) => g.generation_id === selectedGenId)) {
      const latest = [...generations].sort(
        (a, b) => b.generation_number - a.generation_number
      )[0];
      setSelectedGenId(latest.generation_id);
    }
  }, [generations, selectedGenId]);

  const activeGeneration =
    generations.find((g) => g.generation_id === selectedGenId) || null;

  return {
    rosters,
    activeRoster,
    selectedRosterId,
    setSelectedRosterId,
    generations,
    activeGeneration,
    selectedGenId,
    setSelectedGenId,
    isLoading: loadingRosters || loadingGenerations,
  };
}