import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { cacheUserApikey } from '@/utils/api';
import { applyDeviceStatusPush } from '@/utils/deviceStatusCache';
import { subscribeEwelinkRealtime } from '@/utils/ewelinkRealtime';

/**
 * Keep a live eWeLink WebSocket while the popup devices or Monitor tab keeps the realtime session subscribed.
 * Uses a single shared connection (no duplicate popup + background sessions).
 */
export function useDeviceRealtimeSync(enabled: boolean, userApikey?: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || !userApikey) return;

    void cacheUserApikey(userApikey);

    const unsubscribe = subscribeEwelinkRealtime((deviceId, patch) => {
      applyDeviceStatusPush(queryClient, deviceId, patch);
    });

    return unsubscribe;
  }, [enabled, userApikey, queryClient]);
}
