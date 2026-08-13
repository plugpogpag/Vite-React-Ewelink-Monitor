import { useQuery } from '@tanstack/react-query';
import { fetchDevices } from '@/utils/api';
import { queryKeys } from './queryKeys';
import {
  getLanSettings,
  getDeviceCache,
  setDeviceCache,
  thingFromItemData,
  cachedThingsToDevices,
} from '@/utils/lanTransport';

export function useDevicesQuery(familyId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.devices(familyId ?? ''),
    queryFn: async () => {
      const settings = await getLanSettings();
      if (settings.mode === 'lan') {
        return cachedThingsToDevices(await getDeviceCache());
      }
      if (!familyId) {
        if (settings.mode === 'auto') {
          const cache = await getDeviceCache();
          if (cache.length > 0) return cachedThingsToDevices(cache);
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
          const cache = await getDeviceCache();
          if (cache.length > 0) return cachedThingsToDevices(cache);
        }
        throw err;
      }
    },
    enabled: true,
    staleTime: Infinity,
    refetchInterval: false,
  });
}
