import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EwelinkDeviceStatus } from '@/utils/api';
import { queryKeys } from './queryKeys';

/**
 * Subscribe to one device's row in the shared deviceStatuses cache.
 * Re-renders on WebSocket patches without refetching the whole list.
 */
export function useDeviceStatusSlice(
  deviceIds: string[],
  deviceId: string,
): EwelinkDeviceStatus | undefined {
  const queryClient = useQueryClient();
  const stableIds = useMemo(() => [...deviceIds].sort(), [deviceIds]);

  const { data } = useQuery({
    queryKey: queryKeys.deviceStatuses(stableIds),
    queryFn: async () => {
      await Promise.resolve();
      const cached = queryClient.getQueryData<Record<string, EwelinkDeviceStatus>>(
        queryKeys.deviceStatuses(stableIds),
      );
      return cached ?? {};
    },
    enabled: stableIds.length > 0 && stableIds.includes(deviceId),
    staleTime: Infinity,
    structuralSharing: false,
    select: (map) => map[deviceId],
  });

  return data;
}
