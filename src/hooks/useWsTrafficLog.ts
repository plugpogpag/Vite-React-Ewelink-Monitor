import { useEffect, useState } from 'react';
import {
  getWsConnectionState,
  subscribeWsConnectionState,
  type WsConnectionState,
} from '@/utils/ewelinkRealtime';
import {
  clearWsTraffic,
  getWsTrafficSnapshot,
  subscribeWsTraffic,
  type WsTrafficEntry,
} from '@/utils/ewelinkWsTraffic';

export function useWsTrafficLog(): {
  entries: WsTrafficEntry[];
  connectionState: WsConnectionState;
  clear: () => void;
} {
  const [entries, setEntries] = useState<WsTrafficEntry[]>(() =>
    getWsTrafficSnapshot(),
  );
  const [connectionState, setConnectionState] = useState<WsConnectionState>(() =>
    getWsConnectionState(),
  );

  useEffect(() => {
    const unsubTraffic = subscribeWsTraffic((entry) => {
      if (entry === null) {
        setEntries([]);
        return;
      }
      setEntries(getWsTrafficSnapshot());
    });
    const unsubConn = subscribeWsConnectionState(setConnectionState);
    return () => {
      unsubTraffic();
      unsubConn();
    };
  }, []);

  return {
    entries,
    connectionState,
    clear: clearWsTraffic,
  };
}
