import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queryKeys';
import {
  getDeviceCache,
  getLanSettings,
  lanFetchDevices,
  lanPutKeys,
  setLanSettings,
  LAN_CACHE_KEY,
  LAN_SETTINGS_KEY,
  type CachedThing,
  type LanDeviceSnapshot,
  type LanSettings,
  type TransportMode,
} from '@/utils/lanTransport';

const POLL_MS = 1500;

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

function mergeKeys(cache: CachedThing[], manualKeys: Record<string, string>) {
  const byId = new Map<string, { devicekey: string; uiid?: number }>();

  for (const thing of cache) {
    const devicekey = trimOrEmpty(thing.devicekey);
    if (!devicekey) continue;
    byId.set(thing.deviceid, { devicekey, uiid: thing.uiid });
  }

  for (const [deviceid, key] of Object.entries(manualKeys)) {
    const devicekey = trimOrEmpty(key);
    if (!devicekey) continue;
    const prev = byId.get(deviceid);
    byId.set(deviceid, { devicekey, uiid: prev?.uiid });
  }

  return Array.from(byId, ([deviceid, meta]) => ({
    deviceid,
    devicekey: meta.devicekey,
    uiid: meta.uiid,
  }));
}

export function useLanTransport(poll: boolean): {
  settings: LanSettings | undefined;
  snapshots: Record<string, LanDeviceSnapshot>;
  agentOk: boolean;
  setMode: (mode: TransportMode) => Promise<void>;
} {
  const queryClient = useQueryClient();
  const [settings, setSettingsState] = useState<LanSettings>();
  const [cache, setCache] = useState<CachedThing[]>([]);
  const [snapshots, setSnapshots] = useState<Record<string, LanDeviceSnapshot>>({});
  const [agentOk, setAgentOk] = useState(false);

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
        const prevMode = (changes[LAN_SETTINGS_KEY].oldValue as LanSettings | undefined)
          ?.mode;
        const nextMode = (changes[LAN_SETTINGS_KEY].newValue as LanSettings | undefined)
          ?.mode;
        void getLanSettings()
          .then((s) => {
            setSettingsState(s);
            if (prevMode !== undefined && nextMode !== undefined && prevMode !== nextMode) {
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

  const keysPayload = useMemo(() => {
    if (!settings) return [];
    return mergeKeys(cache, settings.manualKeys);
  }, [cache, settings]);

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
      void Promise.resolve().then(() => setAgentOk(false));
      return;
    }

    let stopped = false;

    const tick = async () => {
      try {
        const list = await lanFetchDevices(settings);
        if (stopped) return;
        setAgentOk(true);
        setSnapshots(toSnapshots(list));
      } catch (err) {
        if (stopped) return;
        setAgentOk(false);
        console.error(err);
      }
    };

    void tick();
    const id = window.setInterval(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(id);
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

  return { settings, snapshots, agentOk, setMode };
}

