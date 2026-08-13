import { useQuery } from '@tanstack/react-query';
import { fetchDevices } from '@/utils/api';
import { queryKeys } from './queryKeys';
import {
  getLanSettings,
  getDeviceCache,
  setDeviceCache,
  thingFromItemData,
  cachedThingsToDevices,
  mergeCachedThingsWithManualKeys,
} from '@/utils/lanTransport';

async function devicesFromLanCache(manualKeys: Record<string, string>) {
  const merged = mergeCachedThingsWithManualKeys(await getDeviceCache(), manualKeys);
  return merged.length > 0 ? cachedThingsToDevices(merged) : [];
}

export function useDevicesQuery(familyId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.devices(familyId ?? ''),
    queryFn: async () => {
      const settings = await getLanSettings();
      if (settings.mode === 'lan') {
        return devicesFromLanCache(settings.manualKeys);
      }
      if (!familyId) {
        if (settings.mode === 'auto') {
          return devicesFromLanCache(settings.manualKeys);
        }
        return [];
      }
      try {
        const data = await fetchDevices(familyId);
        const list = data.thingList ?? [];
        await setDeviceCache(list.map((t) => thingFromItemData(t.itemData)));
        return list;
      } catch (err) {
        if (settings.mode === 'auto') {
          const fallback = await devicesFromLanCache(settings.manualKeys);
          if (fallback.length > 0) return fallback;
        }
        throw err;
      }
    },
    enabled: true,
    staleTime: Infinity,
    refetchInterval: false,
  });
}
