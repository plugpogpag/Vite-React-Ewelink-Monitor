import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { seedStatusesFromDevices } from '@/utils/deviceStatusCache';
import { queryKeys } from './queryKeys';

/** Avoids react-hooks/refs: seed key tracked off-ref, keyed by QueryClient. */
const lastSeedKeyByClient = new WeakMap<object, string>();

/**
 * Subscribe to deviceStatuses cache seeded from the devices list.
 * No status REST fetch — live updates come from WebSocket patches.
 *
 * Seed runs synchronously when the devices fingerprint changes so a concurrent
 * useQuery queryFn cannot resolve `{}` and wipe multi-outlet params (504 race).
 * Seed merges with live cache — does not clobber WS / optimistic switch state.
 */
export function useDeviceStatusesFromDevices(devices: EwelinkDevice[]) {
  const queryClient = useQueryClient();
  const stableIds = useMemo(
    () => devices.map((d) => d.itemData.deviceid).sort(),
    [devices],
  );
  const idsKey = stableIds.join('\0');

  const seedKey = useMemo(() => {
    if (devices.length === 0) return null;
    const fingerprint = devices
      .map((d) => {
        const p = d.itemData.params;
        return `${d.itemData.deviceid}:${d.itemData.online}:${JSON.stringify(p ?? null)}`;
      })
      .sort()
      .join('|');
    return `${idsKey}::${fingerprint}`;
  }, [devices, idsKey]);

  if (seedKey === null) {
    lastSeedKeyByClient.delete(queryClient);
  } else if (lastSeedKeyByClient.get(queryClient) !== seedKey) {
    lastSeedKeyByClient.set(queryClient, seedKey);
    seedStatusesFromDevices(queryClient, devices);
  }

  const query = useQuery({
    queryKey: queryKeys.deviceStatuses(stableIds),
    queryFn: async () => {
      await Promise.resolve();
      return (
        queryClient.getQueryData<Record<string, EwelinkDeviceStatus>>(
          queryKeys.deviceStatuses(stableIds),
        ) ?? {}
      );
    },
    enabled: stableIds.length > 0,
    staleTime: Infinity,
    refetchInterval: false,
    // Device cards need fresh map identity when a single device row patches.
    structuralSharing: false,
  });

  return {
    data: query.data ?? {},
    dataUpdatedAt: query.dataUpdatedAt,
  };
}
