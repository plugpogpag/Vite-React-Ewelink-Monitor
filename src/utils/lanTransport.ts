import type { EwelinkDevice } from '@/utils/api';

export type TransportMode = 'auto' | 'cloud' | 'lan';
export type DeviceSource = 'cloud' | 'lan';

export type LanSettings = {
  mode: TransportMode;
  agentPort: number;
  token: string;
  /** Manual deviceid → devicekey overrides. */
  manualKeys: Record<string, string>;
};

export type LanDeviceSnapshot = {
  deviceid: string;
  host?: string;
  localtype?: string;
  seq?: string;
  params: Record<string, unknown>;
  updatedAt: number;
  online: boolean;
};

export type CachedThing = {
  deviceid: string;
  name: string;
  brandName: string;
  productModel: string;
  online: boolean;
  apikey?: string;
  devicekey?: string;
  uiid?: number;
  params?: Record<string, unknown>;
};

export const LAN_SETTINGS_KEY = 'ewelink_lan_settings';
export const LAN_CACHE_KEY = 'ewelink_lan_device_cache';
export const LAN_FRESH_MS = 10_000;
export const DEFAULT_LAN_PORT = 18721;

export function defaultLanSettings(): LanSettings {
  return {
    mode: 'auto',
    agentPort: DEFAULT_LAN_PORT,
    token: '',
    manualKeys: {},
  };
}

export async function getLanSettings(): Promise<LanSettings> {
  const base = defaultLanSettings();
  const stored = (await chrome.storage.local.get(LAN_SETTINGS_KEY))[
    LAN_SETTINGS_KEY
  ] as Partial<LanSettings> | undefined;

  if (!stored) return base;

  return {
    ...base,
    ...stored,
    manualKeys: stored.manualKeys ?? base.manualKeys,
  };
}

export async function setLanSettings(patch: Partial<LanSettings>): Promise<LanSettings> {
  const current = await getLanSettings();
  const next: LanSettings = {
    ...current,
    ...patch,
    manualKeys: patch.manualKeys ?? current.manualKeys,
  };
  await chrome.storage.local.set({ [LAN_SETTINGS_KEY]: next });
  return next;
}

export async function getDeviceCache(): Promise<CachedThing[]> {
  const stored = (await chrome.storage.local.get(LAN_CACHE_KEY))[
    LAN_CACHE_KEY
  ] as CachedThing[] | undefined;
  return Array.isArray(stored) ? stored : [];
}

export async function setDeviceCache(things: CachedThing[]): Promise<void> {
  await chrome.storage.local.set({ [LAN_CACHE_KEY]: things });
}

type ItemDataWithLanFields = EwelinkDevice['itemData'];

export function thingFromItemData(item: ItemDataWithLanFields): CachedThing {
  const name = item.name?.trim() || item.deviceid;
  return {
    deviceid: item.deviceid,
    name,
    brandName: item.brandName,
    productModel: item.productModel,
    online: item.online,
    apikey: item.apikey,
    devicekey: item.devicekey,
    uiid: item.extra?.uiid,
    params: item.params,
  };
}

export function cachedThingsToDevices(things: CachedThing[]): EwelinkDevice[] {
  return things.map((thing) => ({
    itemType: 1,
    itemData: {
      deviceid: thing.deviceid,
      name: thing.name,
      online: thing.online,
      ui: '',
      brandName: thing.brandName,
      productModel: thing.productModel,
      apikey: thing.apikey,
      devicekey: thing.devicekey,
      extra: typeof thing.uiid === 'number' ? { uiid: thing.uiid } : undefined,
      params: thing.params,
    },
  }));
}

/** Overlay manualKeys onto cache. Unknown ids become stubs so LAN-only works. */
export function mergeCachedThingsWithManualKeys(
  cache: CachedThing[],
  manualKeys: Record<string, string>,
): CachedThing[] {
  const byId = new Map<string, CachedThing>();
  for (const thing of cache) {
    byId.set(thing.deviceid, thing);
  }
  for (const [rawId, rawKey] of Object.entries(manualKeys)) {
    const deviceid = rawId.trim();
    const devicekey = rawKey.trim();
    if (!deviceid || !devicekey) continue;
    const prev = byId.get(deviceid);
    if (prev) {
      byId.set(deviceid, { ...prev, devicekey });
    } else {
      // ponytail: stub has no productModel/uiid — POWCT card needs cache or cloud sync
      byId.set(deviceid, {
        deviceid,
        name: deviceid,
        brandName: '',
        productModel: '',
        online: false,
        devicekey,
      });
    }
  }
  return Array.from(byId.values());
}

export function keysFromCachedThings(
  things: CachedThing[],
): { deviceid: string; devicekey: string; uiid?: number }[] {
  const out: { deviceid: string; devicekey: string; uiid?: number }[] = [];
  for (const thing of things) {
    const devicekey = (thing.devicekey ?? '').trim();
    if (!devicekey) continue;
    out.push({
      deviceid: thing.deviceid,
      devicekey,
      uiid: thing.uiid,
    });
  }
  return out;
}

export function pickDeviceSource(
  mode: TransportMode,
  snapshot: LanDeviceSnapshot | undefined,
  nowMs = Date.now(),
): DeviceSource {
  if (mode === 'cloud') return 'cloud';
  if (mode === 'lan') return 'lan';

  if (snapshot && nowMs - snapshot.updatedAt < LAN_FRESH_MS) {
    return 'lan';
  }
  return 'cloud';
}

export function agentBaseUrl(port?: number): string {
  const usePort = port ?? DEFAULT_LAN_PORT;
  return `http://127.0.0.1:${usePort}`;
}

export function agentWsUrl(settings: LanSettings): string {
  const token = requireLanToken(settings);
  const port = settings.agentPort ?? DEFAULT_LAN_PORT;
  return `ws://127.0.0.1:${port}/v1/ws?token=${encodeURIComponent(token)}`;
}

export function parseLanDevicesMessage(raw: string): LanDeviceSnapshot[] | null {
  try {
    const body = JSON.parse(raw) as { devices?: LanDeviceSnapshot[] };
    return Array.isArray(body.devices) ? body.devices : null;
  } catch {
    return null;
  }
}

function requireLanToken(settings: LanSettings): string {
  const token = settings.token.trim();
  if (!token) {
    throw new Error('ตั้งค่า token ของ LAN agent ใน Options');
  }
  return token;
}

export async function lanHealth(settings: LanSettings): Promise<boolean> {
  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(settings.agentPort)}/v1/health`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) return false;
  try {
    const body = (await res.json()) as { ok?: boolean };
    return Boolean(body?.ok);
  } catch {
    return false;
  }
}

export async function lanFetchDevices(settings: LanSettings): Promise<LanDeviceSnapshot[]> {
  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(settings.agentPort)}/v1/devices`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw new Error(`LAN agent error (${res.status})`);
  }
  const body = (await res.json()) as { devices?: LanDeviceSnapshot[] };
  return Array.isArray(body.devices) ? body.devices : [];
}

export async function lanPutKeys(
  settings: LanSettings,
  devices: { deviceid: string; devicekey: string; uiid?: number }[],
): Promise<void> {
  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(settings.agentPort)}/v1/keys`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ devices }),
  });
  if (!res.ok) {
    throw new Error(`LAN agent error (${res.status})`);
  }
}

export async function lanCommand(
  settings: LanSettings,
  deviceid: string,
  command: string,
  data: Record<string, unknown>,
): Promise<void> {
  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(settings.agentPort)}/v1/command`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ deviceid, command, data }),
  });
  if (!res.ok) {
    throw new Error(`LAN agent error (${res.status})`);
  }
}

