import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queryKeys';
import {
  agentWsUrl,
  defaultLanSettings,
  getDeviceCache,
  getLanSettings,
  keysFromCachedThings,
  lanFetchDevices,
  lanPutKeys,
  mergeCachedThingsWithManualKeys,
  dispatchLanAgentMessage,
  setLanAgentSocket,
  setLanSettings,
  LAN_CACHE_KEY,
  LAN_SETTINGS_KEY,
  type CachedThing,
  type LanDeviceSnapshot,
  type LanSettings,
  type TransportMode,
} from '@/utils/lanTransport';
import type { WsConnectionState } from '@/utils/ewelinkRealtime';
import { appendWsTraffic } from '@/utils/ewelinkWsTraffic';

const POLL_MS = 1500;
const WS_RECONNECT_MS = 2000;

function toSnapshots(list: LanDeviceSnapshot[]): Record<string, LanDeviceSnapshot> {
  const out: Record<string, LanDeviceSnapshot> = {};
  for (const s of list) {
    out[s.deviceid] = s;
  }
  return out;
}

function trimOrEmpty(v: string | undefined): string {
  return (v ?? '').trim();
}

function sameManualKeys(
  a: Record<string, string> | undefined,
  b: Record<string, string> | undefined,
): boolean {
  const left = a ?? {};
  const right = b ?? {};
  const ids = Object.keys(left);
  if (ids.length !== Object.keys(right).length) return false;
  return ids.every((id) => left[id] === right[id]);
}

export function useLanTransport(poll: boolean): {
  settings: LanSettings | undefined;
  snapshots: Record<string, LanDeviceSnapshot>;
  agentOk: boolean;
  wsState: WsConnectionState;
  setMode: (mode: TransportMode) => Promise<void>;
} {
  const queryClient = useQueryClient();
  const [settings, setSettingsState] = useState<LanSettings>();
  const [cache, setCache] = useState<CachedThing[]>([]);
  const [snapshots, setSnapshots] = useState<Record<string, LanDeviceSnapshot>>({});
  const [agentOk, setAgentOk] = useState(false);
  const [wsState, setWsState] = useState<WsConnectionState>('idle');

  const putKeysAbortRef = useRef({ aborted: false });

  const invalidateDevices = useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: [...queryKeys.all, 'devices'],
      exact: false,
    });
  }, [queryClient]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const [s, c] = await Promise.all([getLanSettings(), getDeviceCache()]);
        if (!mounted) return;
        setSettingsState(s);
        setCache(c);
      } catch (err) {
        console.error(err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: 'sync' | 'local' | 'managed' | 'session',
    ) => {
      if (areaName !== 'local') return;

      const hasSettings = LAN_SETTINGS_KEY in changes;
      const hasCache = LAN_CACHE_KEY in changes;
      if (!hasSettings && !hasCache) return;

      if (hasSettings) {
        const fallback = defaultLanSettings();
        const prev = (changes[LAN_SETTINGS_KEY].oldValue as LanSettings | undefined) ?? fallback;
        const next = (changes[LAN_SETTINGS_KEY].newValue as LanSettings | undefined) ?? fallback;
        void getLanSettings()
          .then((s) => {
            setSettingsState(s);
            if (prev.mode !== next.mode || !sameManualKeys(prev.manualKeys, next.manualKeys)) {
              invalidateDevices();
            }
          })
          .catch((err) => console.error(err));
      }
      if (hasCache) {
        void getDeviceCache()
          .then((c) => setCache(c))
          .catch((err) => console.error(err));
      }
    };

    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [invalidateDevices]);

  const manualKeys = settings?.manualKeys;
  const keysPayload = useMemo(() => {
    if (!manualKeys) return [];
    return keysFromCachedThings(mergeCachedThingsWithManualKeys(cache, manualKeys));
  }, [cache, manualKeys]);

  useEffect(() => {
    if (!settings) return;
    if (!trimOrEmpty(settings.token)) return;
    if (keysPayload.length === 0) return;

    const abort = { aborted: false };
    putKeysAbortRef.current = abort;

    void (async () => {
      try {
        await lanPutKeys(settings, keysPayload);
      } catch (err) {
        if (!abort.aborted) console.error(err);
      }
    })();

    return () => {
      abort.aborted = true;
    };
  }, [keysPayload, settings]);

  useEffect(() => {
    if (!poll || !settings || settings.mode === 'cloud' || !trimOrEmpty(settings.token)) {
      void Promise.resolve().then(() => {
        setAgentOk(false);
        setWsState('idle');
      });
      return;
    }

    let stopped = false;
    let socket: WebSocket | null = null;
    let reconnectTimer = 0;
    let pollTimer = 0;
    let polling = false;
    let wsOpened = false;

    const stopPoll = () => {
      if (!pollTimer) return;
      window.clearInterval(pollTimer);
      pollTimer = 0;
    };

    const startPoll = () => {
      if (stopped || pollTimer) return;
      polling = true;
      const tick = async () => {
        try {
          const list = await lanFetchDevices(settings);
          if (stopped || !polling) return;
          setAgentOk(true);
          setSnapshots(toSnapshots(list));
        } catch (err) {
          if (stopped || !polling) return;
          setAgentOk(false);
          console.error(err);
        }
      };
      void tick();
      pollTimer = window.setInterval(() => void tick(), POLL_MS);
    };

    const connectWs = () => {
      if (stopped) return;
      let url: string;
      try {
        url = agentWsUrl(settings);
      } catch (err) {
        console.error(err);
        setAgentOk(false);
        setWsState('closed');
        return;
      }

      setWsState('connecting');
      const next = new WebSocket(url);
      socket = next;

      next.onopen = () => {
        if (stopped) return;
        wsOpened = true;
        polling = false;
        stopPoll();
        setLanAgentSocket(next);
        setAgentOk(true);
        setWsState('open');
      };

      next.onmessage = (event) => {
        if (stopped || typeof event.data !== 'string') return;
        if (settings.mode === 'lan') appendWsTraffic('in', event.data);
        const list = dispatchLanAgentMessage(event.data);
        if (!list) return;
        setSnapshots(toSnapshots(list));
        setAgentOk(true);
      };

      next.onclose = () => {
        if (socket === next) {
          socket = null;
          setLanAgentSocket(null);
        }
        if (stopped) return;
        setWsState('closed');
        if (!wsOpened && !polling) {
          startPoll();
          return;
        }
        if (polling) return;
        setAgentOk(false);
        reconnectTimer = window.setTimeout(connectWs, WS_RECONNECT_MS);
      };
    };

    connectWs();

    return () => {
      stopped = true;
      stopPoll();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        setLanAgentSocket(null);
        socket.close();
      }
    };
  }, [poll, settings]);

  const setMode = useCallback(
    async (mode: TransportMode) => {
      try {
        const next = await setLanSettings({ mode });
        setSettingsState(next);
      } catch (err) {
        console.error(err);
      } finally {
        invalidateDevices();
      }
    },
    [invalidateDevices],
  );

  return { settings, snapshots, agentOk, wsState, setMode };
}

