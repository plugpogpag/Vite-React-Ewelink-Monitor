import type { EwelinkDevice } from '@/utils/api';
import { appendWsTraffic } from '@/utils/ewelinkWsTraffic';

export type TransportMode = 'auto' | 'cloud' | 'lan';
export type DeviceSource = 'cloud' | 'lan';

export type LanSettings = {
  mode: TransportMode;
  /** Loopback, private IPv4, or `*.local` — never a public internet host. */
  agentHost: string;
  agentPort: number;
  /** Optional second host (e.g. Tailscale 100.x / *.ts.net) tried when agentHost is unreachable. '' = none. */
  fallbackHost: string;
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
export const DEFAULT_LAN_HOST = '127.0.0.1';
export const DEFAULT_LAN_PORT = 18721;

const MDNS_HOST =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.local$/i;

export function defaultLanSettings(): LanSettings {
  return {
    mode: 'auto',
    agentHost: DEFAULT_LAN_HOST,
    agentPort: DEFAULT_LAN_PORT,
    fallbackHost: '',
    token: '',
    manualKeys: {},
  };
}

/** Strip URL junk; map `localhost` → `127.0.0.1`. Empty → default loopback. */
export function normalizeAgentHost(raw?: string): string {
  let host = (raw ?? '').trim();
  host = host.replace(/^(https?|wss?):\/\//i, '');
  const at = host.lastIndexOf('@');
  if (at >= 0) host = host.slice(at + 1);
  host = host.split('/')[0]?.split('\\')[0] ?? '';
  if (/^\[.*\]:\d+$/.test(host)) {
    host = host.replace(/:\d+$/, '');
  } else if (/^(\d{1,3}\.){3}\d{1,3}:\d+$/.test(host) || /^[a-z0-9.-]+:\d+$/i.test(host)) {
    host = host.replace(/:\d+$/, '');
  }
  host = host.replace(/^\[|\]$/g, '').trim().toLowerCase();
  if (!host || host === 'localhost') return DEFAULT_LAN_HOST;
  return host;
}

function parseIpv4(host: string): [number, number, number, number] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const oct = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] as [
    number,
    number,
    number,
    number,
  ];
  if (oct.some((n) => n > 255)) return null;
  return oct;
}

export function isLoopbackAgentHost(host: string): boolean {
  return normalizeAgentHost(host) === DEFAULT_LAN_HOST;
}

const TS_NET_HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net$/i;

/** Connect target only: loopback, RFC1918, mDNS `*.local`, or Tailscale (100.64/10, `*.ts.net`). Not `0.0.0.0`. */
export function isAllowedLanAgentHost(raw?: string): boolean {
  const host = normalizeAgentHost(raw);
  if (host === DEFAULT_LAN_HOST) return true;
  const oct = parseIpv4(host);
  if (oct) {
    const [a, b] = oct;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Tailscale CGNAT
    return false;
  }
  return MDNS_HOST.test(host) || TS_NET_HOST.test(host);
}

export function agentOriginPatterns(host: string, port = DEFAULT_LAN_PORT): string[] {
  const h = normalizeAgentHost(host);
  return [`http://${h}:${port}/*`, `ws://${h}:${port}/*`];
}

export async function ensureAgentHostPermission(
  settings: Pick<LanSettings, 'agentHost' | 'agentPort'> & { fallbackHost?: string },
): Promise<void> {
  const port = settings.agentPort ?? DEFAULT_LAN_PORT;
  const hosts = [settings.agentHost, settings.fallbackHost]
    .filter((h, i) => i === 0 || (h ?? '').trim())
    .map((h) => normalizeAgentHost(h));
  for (const host of hosts) {
    if (!isAllowedLanAgentHost(host)) {
      throw new Error(
        'โฮสต์ agent ต้องเป็น 127.0.0.1, IP วงบ้าน (10/8, 172.16/12, 192.168/16), *.local หรือ Tailscale (100.64/10, *.ts.net)',
      );
    }
  }
  const remote = hosts.filter((h) => !isLoopbackAgentHost(h));
  if (remote.length === 0) return;

  const origins = remote.flatMap((h) => agentOriginPatterns(h, port));
  const api = chrome.permissions;
  if (!api?.request) {
    throw new Error('เบราว์เซอร์นี้ขอสิทธิ์เข้าถึง LAN agent ไม่ได้');
  }
  // request() immediately (no prior await) so MV3 still has the user gesture.
  // Already-granted origins resolve true without a prompt.
  const ok = await api.request({ origins });
  if (!ok) {
    throw new Error('ต้องอนุญาตให้ส่วนขยายเข้าถึง LAN agent บนโฮสต์นี้');
  }
}

export async function getLanSettings(): Promise<LanSettings> {
  const base = defaultLanSettings();
  const stored = (await chrome.storage.local.get(LAN_SETTINGS_KEY))[
    LAN_SETTINGS_KEY
  ] as Partial<LanSettings> | undefined;

  if (!stored) return base;

  const agentHost = normalizeAgentHost(stored.agentHost ?? base.agentHost);
  const fallbackRaw = (stored.fallbackHost ?? '').trim();
  const fallbackHost =
    fallbackRaw && isAllowedLanAgentHost(fallbackRaw) ? normalizeAgentHost(fallbackRaw) : '';

  return {
    ...base,
    ...stored,
    agentHost: isAllowedLanAgentHost(agentHost) ? agentHost : base.agentHost,
    fallbackHost,
    agentPort:
      typeof stored.agentPort === 'number' && stored.agentPort > 0
        ? stored.agentPort
        : base.agentPort,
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

export function agentBaseUrl(
  settings?: Pick<LanSettings, 'agentHost' | 'agentPort'>,
): string {
  const host = normalizeAgentHost(settings?.agentHost);
  const port = settings?.agentPort ?? DEFAULT_LAN_PORT;
  return `http://${host}:${port}`;
}

export function agentWsUrl(settings: LanSettings): string {
  const token = requireLanToken(settings);
  const host = normalizeAgentHost(settings.agentHost);
  const port = settings.agentPort ?? DEFAULT_LAN_PORT;
  return `ws://${host}:${port}/v1/ws?token=${encodeURIComponent(token)}`;
}

export function parseLanDevicesMessage(raw: string): LanDeviceSnapshot[] | null {
  try {
    const body = JSON.parse(raw) as { devices?: LanDeviceSnapshot[] };
    return Array.isArray(body.devices) ? body.devices : null;
  } catch {
    return null;
  }
}

const LAN_COMMAND_TIMEOUT_MS = 8_000;

let lanAgentWs: WebSocket | null = null;
let lanCommandSeq = 0;
const lanCommandWaiters = new Map<
  string,
  { resolve: () => void; reject: (err: Error) => void }
>();

function failLanCommandWaiters(err: Error): void {
  const waiters = [...lanCommandWaiters.values()];
  lanCommandWaiters.clear();
  for (const waiter of waiters) waiter.reject(err);
}

export function setLanAgentSocket(ws: WebSocket | null): void {
  if (lanAgentWs === ws) return;
  failLanCommandWaiters(new Error('LAN WebSocket หลุด'));
  lanAgentWs = ws;
}

export function lanAgentSocketOpen(): boolean {
  return lanAgentWs?.readyState === 1; // WebSocket.OPEN
}

/** agent ส่งคำสั่งถึงเครื่องแล้ว แต่เครื่องตอบ error — agent รุ่นเก่ายังบอก ok:true */
function deviceRejection(reply: unknown): Error | null {
  const result = (reply as { result?: { status?: unknown; body?: { error?: unknown } | null } } | null)?.result;
  const code = result?.body?.error;
  if (typeof code === 'number' && code !== 0) {
    return new Error(`อุปกรณ์ไม่รับคำสั่งผ่าน LAN (error ${code})`);
  }
  return typeof result?.status === 'number' && result.status >= 400
    ? new Error(`อุปกรณ์ไม่รับคำสั่งผ่าน LAN (HTTP ${result.status})`)
    : null;
}

/** Resolve a pending WS command ack, or parse a snapshot push. */
export function dispatchLanAgentMessage(raw: string): LanDeviceSnapshot[] | null {
  try {
    const body = JSON.parse(raw) as Record<string, unknown>;
    if (
      body &&
      typeof body === 'object' &&
      body.id != null &&
      typeof body.ok === 'boolean'
    ) {
      const id = String(body.id);
      const waiter = lanCommandWaiters.get(id);
      if (waiter) {
        lanCommandWaiters.delete(id);
        const rejected = deviceRejection(body);
        if (rejected) waiter.reject(rejected);
        else if (body.ok) waiter.resolve();
        else {
          waiter.reject(
            new Error(typeof body.error === 'string' ? body.error : 'LAN command failed'),
          );
        }
      }
      return null;
    }
  } catch {
    // fall through to snapshot parse
  }
  return parseLanDevicesMessage(raw);
}

export function resetLanAgentSocketForTests(): void {
  lanAgentWs = null;
  lanCommandSeq = 0;
  lanCommandWaiters.clear();
}

export function sendLanAgentCommand(
  deviceid: string,
  command: string,
  data: Record<string, unknown>,
  logTraffic = false,
): Promise<void> {
  const ws = lanAgentWs;
  if (!ws || ws.readyState !== 1) {
    throw new Error('LAN_WS_UNAVAILABLE');
  }
  lanCommandSeq += 1;
  const id = String(lanCommandSeq);
  const raw = JSON.stringify({ id, deviceid, command, data });
  if (logTraffic) appendWsTraffic('out', raw);
  return new Promise((resolveDone, rejectDone) => {
    const timer = setTimeout(() => {
      lanCommandWaiters.delete(id);
      rejectDone(new Error('WebSocket timeout สั่งอุปกรณ์ LAN'));
    }, LAN_COMMAND_TIMEOUT_MS);
    lanCommandWaiters.set(id, {
      resolve: () => {
        clearTimeout(timer);
        resolveDone();
      },
      reject: (err) => {
        clearTimeout(timer);
        rejectDone(err);
      },
    });
    try {
      ws.send(raw);
    } catch (err) {
      lanCommandWaiters.delete(id);
      clearTimeout(timer);
      rejectDone(err instanceof Error ? err : new Error('LAN WebSocket send failed'));
    }
  });
}

function requireLanToken(settings: LanSettings): string {
  const token = settings.token.trim();
  if (!token) {
    throw new Error('ตั้งค่า token ของ LAN agent ใน Options');
  }
  return token;
}

export async function lanHealth(settings: LanSettings, timeoutMs?: number): Promise<boolean> {
  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(settings)}/v1/health`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  if (!res.ok) return false;
  try {
    const body = (await res.json()) as { ok?: boolean };
    return Boolean(body?.ok);
  } catch {
    return false;
  }
}

const HOST_PROBE_MS = 1500;

/** Host currently in use by the popup connection (set by useLanTransport). */
let activeAgentHost: string | null = null;

export function setActiveAgentHost(host: string | null): void {
  activeAgentHost = host;
}

/** Settings pointed at the host in use right now (primary unless we fell back). */
export function withActiveHost(settings: LanSettings): LanSettings {
  return activeAgentHost ? { ...settings, agentHost: activeAgentHost } : settings;
}

/** Primary if its health check answers quickly, else fallback (if set), else primary. */
export async function resolveAgentHost(settings: LanSettings): Promise<string> {
  const primary = normalizeAgentHost(settings.agentHost);
  const fallback = settings.fallbackHost?.trim() ? normalizeAgentHost(settings.fallbackHost) : '';
  if (!fallback || fallback === primary) return primary;
  const up = (agentHost: string) =>
    lanHealth({ ...settings, agentHost }, HOST_PROBE_MS).catch(() => false);
  if (await up(primary)) return primary;
  if (await up(fallback)) return fallback;
  return primary;
}

export async function lanFetchDevices(settings: LanSettings): Promise<LanDeviceSnapshot[]> {
  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(settings)}/v1/devices`;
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
  const url = `${agentBaseUrl(settings)}/v1/keys`;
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
  const payload = { deviceid, command, data };
  const log = settings.mode === 'lan';

  if (lanAgentSocketOpen()) {
    try {
      await sendLanAgentCommand(deviceid, command, data, log);
      return;
    } catch (err) {
      if (!(err instanceof Error) || err.message !== 'LAN_WS_UNAVAILABLE') {
        throw err instanceof Error ? err : new Error('LAN command failed');
      }
    }
  }

  const token = requireLanToken(settings);
  const url = `${agentBaseUrl(withActiveHost(settings))}/v1/command`;
  if (log) appendWsTraffic('out', JSON.stringify({ path: '/v1/command', ...payload }));
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    if (log && raw) appendWsTraffic('in', raw);
    let reply: unknown = null;
    try {
      reply = JSON.parse(raw);
    } catch {
      // ไม่ใช่ JSON — ใช้ข้อความตาม status
    }
    throw deviceRejection(reply) ?? new Error(`LAN agent error (${res.status})`);
  }
  const rejected = deviceRejection(await res.json().catch(() => null));
  if (rejected) throw rejected;
}

