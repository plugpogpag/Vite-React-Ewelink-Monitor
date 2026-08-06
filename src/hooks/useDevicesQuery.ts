import { useQuery } from '@tanstack/react-query';
import { fetchDevices } from '@/utils/api';
import { queryKeys } from './queryKeys';

export function useDevicesQuery(familyId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.devices(familyId ?? ''),
    queryFn: async () => {
      if (!familyId) return [];
      const data = await fetchDevices(familyId);
      return data.thingList ?? [];
    },
    enabled: Boolean(familyId),
    staleTime: Infinity,
    refetchInterval: false,
  });
}
