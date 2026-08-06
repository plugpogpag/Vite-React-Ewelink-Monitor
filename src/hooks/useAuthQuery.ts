import { useQuery } from '@tanstack/react-query';
import { fetchFamilies, getAuthStatus } from '@/utils/api';
import { queryKeys } from './queryKeys';

export function useAuthStatusQuery() {
  return useQuery({
    queryKey: queryKeys.auth(),
    queryFn: getAuthStatus,
    staleTime: 10_000,
  });
}

export function useFamiliesQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.families(),
    queryFn: async () => {
      const data = await fetchFamilies();
      return data.familyList ?? [];
    },
    enabled,
    staleTime: 60_000,
  });
}
