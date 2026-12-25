import { supportsHourlyKwh } from '@/billing/hourlySupport';
import {
  buildOAuthUrl,
  exchangeCode,
  ewelinkFetch,
  getRedirectUri,
  refreshAccessToken,
  type EwelinkRegion,
} from '@/utils/ewelink';
import {
  clearTokens,
  getAppConfig,
  getTokens,
  isAuthenticated,
  setTokens,
  type TokenData,
} from '@/utils/storage';
import { MSG_START_LOGIN, type StartLoginResponse } from '@/utils/messages';

export type EwelinkFamily = {
  id: string;
  name: string;
  index: number;
};

export type EwelinkDevice = {
  itemType: number;
  itemData: {
    deviceid: string;
    name: string;
    online: boolean;
    ui: string;
    brandName: string;
    productModel: string;
    apikey?: string;
    devicekey?: string;
    extra?: {
      uiid?: number;
    };
    params?: Record<string, unknown>;
  };
};

export type EwelinkDeviceStatus = {
  params: Record<string, unknown>;
  online?: boolean;
  /** Last applied WS `d_seq` for this device (skip duplicate measurement reports). */
  dSeq?: number | string;
};

function randomState(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function requireConfig() {
  const config = await getAppConfig();
  if (!config) {
    throw new Error('ตั้งค่า App ID / App Secret ในหน้า Options ก่อน');
  }
  return config;
}

export async function getValidAccessToken(): Promise<{
  token: string;
  region: EwelinkRegion;
  appId: string;
}> {
  const config = await requireConfig();
  const stored = await getTokens();
  if (!stored) {
    throw new Error('Not authenticated');
  }

  if (Date.now() < stored.atExpiredTime - 60_000) {
    return { token: stored.accessToken, region: stored.region, appId: config.appId };
  }

  const refreshed = await refreshAccessToken(config.region, config.appId, stored.refreshToken);
  const next: TokenData = {
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken,
    atExpiredTime: refreshed.atExpiredTime,
    rtExpiredTime: refreshed.rtExpiredTime,
    region: config.region,
  };
  await setTokens(next);
  return { token: next.accessToken, region: config.region, appId: config.appId };
}

export async function getAuthStatus() {
  return { authenticated: await isAuthenticated() };
}

export async function startLogin(): Promise<void> {
  const config = await requireConfig();
  const redirectUri = getRedirectUri();
  const state = randomState();
  const url = await buildOAuthUrl(
    config.region,
    config.appId,
    config.appSecret,
    redirectUri,
    state,
  );

  const responseUrl = await chrome.identity.launchWebAuthFlow({
    url,
    interactive: true,
  });

  if (!responseUrl) {
    throw new Error('ยกเลิกการเข้าสู่ระบบ');
  }

  const parsed = new URL(responseUrl);
  const code = parsed.searchParams.get('code');
  const returnedState = parsed.searchParams.get('state');
  const callbackRegion = parsed.searchParams.get('region');

  if (!code || returnedState !== state) {
    throw new Error('OAuth callback ไม่ถูกต้อง');
  }

  const region =
    callbackRegion === 'as' ||
    callbackRegion === 'cn' ||
    callbackRegion === 'us' ||
    callbackRegion === 'eu'
      ? callbackRegion
      : config.region;

  const tokenData = await exchangeCode(
    region,
    config.appId,
    config.appSecret,
    code,
    redirectUri,
  );

  // อาจเข้าด้วยบัญชีอื่นโดยไม่ได้กดออกก่อน
  await chrome.storage.local.remove(USER_APIKEY_KEY);
  await setTokens({
    accessToken: tokenData.accessToken,
    refreshToken: tokenData.refreshToken,
    atExpiredTime: tokenData.atExpiredTime,
    rtExpiredTime: tokenData.rtExpiredTime,
    region,
  });
}

/** Ask the service worker to run OAuth so the popup closing does not abort token save. */
export function requestLoginFromBackground(): Promise<StartLoginResponse> {
  return chrome.runtime.sendMessage({ type: MSG_START_LOGIN }) as Promise<StartLoginResponse>;
}

export async function logout() {
  await clearTokens();
  await chrome.storage.local.remove(USER_APIKEY_KEY);
}

const USER_APIKEY_KEY = 'ewelink_user_apikey';

export async function cacheUserApikey(apikey: string) {
  await chrome.storage.local.set({ [USER_APIKEY_KEY]: apikey });
}

/** User apikey for WebSocket userOnline — from cache or device list (profile API often blocked). */
export async function resolveUserApikey(): Promise<string> {
  const cached = await chrome.storage.local.get(USER_APIKEY_KEY);
  const stored = cached[USER_APIKEY_KEY] as string | undefined;
  if (stored) return stored;

  const families = await fetchFamilies();
  for (const family of families.familyList ?? []) {
    const things = await fetchDevices(family.id);
    for (const thing of things.thingList ?? []) {
      const key = thing.itemData.apikey;
      if (key) {
        await cacheUserApikey(key);
        return key;
      }
    }
  }
  throw new Error('ไม่พบ apikey — กดรีเฟรชรายการอุปกรณ์แล้วลองใหม่');
}

export async function fetchFamilies() {
  const { token, region, appId } = await getValidAccessToken();
  return ewelinkFetch<{ familyList: EwelinkFamily[] }>(region, appId, token, '/v2/family');
}

export async function fetchDevices(familyId: string) {
  const { token, region, appId } = await getValidAccessToken();
  return ewelinkFetch<{ thingList: EwelinkDevice[] }>(
    region,
    appId,
    token,
    `/v2/device/thing?familyid=${encodeURIComponent(familyId)}`,
  );
}

export async function fetchDeviceStatus(deviceId: string) {
  const { token, region, appId } = await getValidAccessToken();
  return ewelinkFetch<EwelinkDeviceStatus>(
    region,
    appId,
    token,
    `/v2/device/thing/status?type=1&id=${encodeURIComponent(deviceId)}`,
  );
}

export async function setDeviceParams(
  deviceId: string,
  params: Record<string, unknown>,
) {
  const { token, region, appId } = await getValidAccessToken();
  return ewelinkFetch<unknown>(region, appId, token, '/v2/device/thing/status', {
    method: 'POST',
    body: JSON.stringify({ type: 1, id: deviceId, params }),
  });
}

function pickHoursHex(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.hoursKwhData === 'string' && obj.hoursKwhData.length >= 3) {
    return obj.hoursKwhData;
  }
  for (const nestKey of ['params', 'config'] as const) {
    const nest = obj[nestKey];
    if (nest && typeof nest === 'object') {
      const v = (nest as Record<string, unknown>).hoursKwhData;
      if (typeof v === 'string' && v.length >= 3) return v;
    }
  }
  return null;
}

async function readCachedHours(deviceId: string): Promise<Record<string, unknown> | null> {
  const status = await fetchDeviceStatus(deviceId);
  const hex = pickHoursHex(status) ?? pickHoursHex(status.params);
  if (!hex) return null;
  return { hoursKwhData: hex, params: status.params };
}

function pickHundredDaysHex(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.hundredDaysKwhData === 'string' && obj.hundredDaysKwhData.length >= 6) {
    return obj.hundredDaysKwhData;
  }
  for (const nestKey of ['params', 'config'] as const) {
    const nest = obj[nestKey];
    if (nest && typeof nest === 'object') {
      const v = (nest as Record<string, unknown>).hundredDaysKwhData;
      if (typeof v === 'string' && v.length >= 6) return v;
    }
  }
  return null;
}

async function readCachedHundredDays(
  deviceId: string,
): Promise<Record<string, unknown> | null> {
  const status = await fetchDeviceStatus(deviceId);
  const hex = pickHundredDaysHex(status) ?? pickHundredDaysHex(status.params);
  if (!hex) return null;
  return { hundredDaysKwhData: hex, params: status.params };
}

export type DeviceThing = {
  apikey?: string;
  name: string;
  /** false = คลาวด์ไม่มีประวัติรายชั่วโมงของเครื่องนี้ */
  hourly: boolean;
};

/** Resolve deviceid → apikey, display name and hourly support from all families. */
export async function resolveDeviceThings(
  deviceIds: string[],
): Promise<Map<string, DeviceThing>> {
  const wanted = new Set(deviceIds);
  const out = new Map<string, DeviceThing>();
  const families = await fetchFamilies();
  for (const family of families.familyList ?? []) {
    const things = await fetchDevices(family.id);
    for (const thing of things.thingList ?? []) {
      const id = thing.itemData.deviceid;
      if (!wanted.has(id)) continue;
      const prev = out.get(id);
      out.set(id, {
        apikey: thing.itemData.apikey ?? prev?.apikey,
        name: thing.itemData.name?.trim() || thing.itemData.deviceid,
        hourly: supportsHourlyKwh(thing.itemData),
      });
    }
  }
  return out;
}

/** Resolve deviceid → apikey from all families (needed for WebSocket trigger). */
export async function resolveDeviceApikeys(
  deviceIds: string[],
): Promise<Record<string, string>> {
  const things = await resolveDeviceThings(deviceIds);
  const out: Record<string, string> = {};
  for (const [id, meta] of things) {
    if (meta.apikey) out[id] = meta.apikey;
  }
  return out;
}

/** Resolve deviceid → display name from all families. */
export async function resolveDeviceNames(
  deviceIds: string[],
): Promise<Record<string, string>> {
  const things = await resolveDeviceThings(deviceIds);
  const out: Record<string, string> = {};
  for (const [id, meta] of things) {
    out[id] = meta.name;
  }
  return out;
}

/**
 * Fetch hourly kWh history via getHoursKwh (WebSocket).
 * Cloud may 504 while data still lands in GET status — poll as fallback.
 */
export async function requestHoursKwh(
  deviceId: string,
  apikey?: string,
  range: { start: number; end: number } = { start: 0, end: 743 },
) {
  const key = apikey ?? (await resolveDeviceApikeys([deviceId]))[deviceId];
  if (!key) {
    throw new Error('ไม่พบ apikey ของอุปกรณ์ — รีเฟรชรายการอุปกรณ์แล้วลองใหม่');
  }

  const { token, region, appId } = await getValidAccessToken();
  const { wsRequestDeviceParams } = await import('@/utils/ewelinkWs');

  const wsPromise = wsRequestDeviceParams({
    region,
    accessToken: token,
    appId,
    deviceId,
    apikey: key,
    params: { getHoursKwh: range },
    expectKeys: ['hoursKwhData'],
    timeoutMs: 22_000,
    softFailErrors: [504],
  }).catch(() => null);

  let wsResult: Record<string, unknown> | null | undefined;
  void wsPromise.then((r) => {
    wsResult = r;
  });

  const deadline = Date.now() + 24_000;
  while (Date.now() < deadline) {
    if (wsResult && pickHoursHex(wsResult)) return wsResult;

    try {
      const fromGet = await readCachedHours(deviceId);
      if (fromGet) return fromGet;
    } catch {
      /* keep trying */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  if (wsResult && pickHoursHex(wsResult)) return wsResult;

  throw new Error(
    'ดึงประวัติรายชั่วโมงไม่สำเร็จ — ตรวจว่ามิเตอร์ออนไลน์ หรือเปิดหน้ามิเตอร์ในแอป eWeLink แล้วกดดึงอีกครั้ง',
  );
}

/**
 * Fetch 100-day kWh history.
 * REST POST returns 4002 on POWCT — trigger via WebSocket, then read result from
 * WS payload and/or GET status (cloud may 504 while data still lands in status).
 */
export async function requestHundredDaysKwh(deviceId: string, apikey?: string) {
  const cached = await readCachedHundredDays(deviceId);
  if (cached) return cached;

  const key = apikey ?? (await resolveDeviceApikeys([deviceId]))[deviceId];
  if (!key) {
    throw new Error('ไม่พบ apikey ของอุปกรณ์ — รีเฟรชรายการอุปกรณ์แล้วลองใหม่');
  }

  const { token, region, appId } = await getValidAccessToken();
  const { wsRequestDeviceParams } = await import('@/utils/ewelinkWs');

  const wsPromise = wsRequestDeviceParams({
    region,
    accessToken: token,
    appId,
    deviceId,
    apikey: key,
    params: { hundredDaysKwh: 'get' },
    expectKeys: ['hundredDaysKwhData'],
    timeoutMs: 22_000,
    softFailErrors: [504],
  }).catch(() => null);

  let wsResult: Record<string, unknown> | null | undefined;
  void wsPromise.then((r) => {
    wsResult = r;
  });

  const deadline = Date.now() + 24_000;
  while (Date.now() < deadline) {
    if (wsResult && pickHundredDaysHex(wsResult)) return wsResult;

    try {
      const fromGet = await readCachedHundredDays(deviceId);
      if (fromGet) return fromGet;
    } catch {
      /* keep trying */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  if (wsResult && pickHundredDaysHex(wsResult)) return wsResult;

  throw new Error(
    'ดึงประวัติรายวันไม่สำเร็จ — ตรวจว่ามิเตอร์ออนไลน์ หรือเปิดหน้ามิเตอร์ในแอป eWeLink แล้วกดดึงอีกครั้ง',
  );
}
