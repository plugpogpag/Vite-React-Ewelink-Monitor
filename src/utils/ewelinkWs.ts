import type { EwelinkRegion } from '@/utils/ewelink';

const DISPATCH_HOSTS: Record<EwelinkRegion, string> = {
  as: 'https://as-dispa.coolkit.cc/dispatch/app',
  cn: 'https://cn-dispa.coolkit.cn/dispatch/app',
  us: 'https://us-dispa.coolkit.cc/dispatch/app',
  eu: 'https://eu-dispa.coolkit.cc/dispatch/app',
};

function randomNonce(length = 8): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b! % alphabet.length]!).join('');
}

type DispatchResponse = {
  error: number;
  domain?: string;
  port?: number;
  msg?: string;
};

/**
 * CoolKit historical energy (getHoursKwh / hundredDaysKwh) must go over the
 * device WebSocket. REST POST /v2/device/thing/status often returns 4002 for POWCT.
 *
 * Note: cloud may return a *server* sequence (not our client sequence) and may
 * reply 504 while the device still pushes hundredDaysKwhData afterward — so we
 * match on payload keys / deviceid, and optionally ignore transient 504.
 */
export async function wsRequestDeviceParams(options: {
  region: EwelinkRegion;
  accessToken: string;
  appId: string;
  deviceId: string;
  /** Device owner apikey (from thing list). */
  apikey: string;
  /** Current user apikey; defaults to device apikey for owned devices. */
  selfApikey?: string;
  params: Record<string, unknown>;
  /** Keys to look for in the response params/config (e.g. hoursKwhData). */
  expectKeys: string[];
  timeoutMs?: number;
  /** Error codes that should not abort the wait (e.g. 504 while data may still arrive). */
  softFailErrors?: number[];
}): Promise<Record<string, unknown>> {
  const {
    region,
    accessToken,
    appId,
    deviceId,
    apikey,
    selfApikey = apikey,
    params,
    expectKeys,
    timeoutMs = 12_000,
    softFailErrors = [],
  } = options;

  const dispatchRes = await fetch(DISPATCH_HOSTS[region], {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-CK-Appid': appId,
      'X-CK-Nonce': randomNonce(8),
      'Content-Type': 'application/json',
    },
  });
  const dispatchJson = (await dispatchRes.json()) as DispatchResponse;
  if (dispatchJson.error !== 0 || !dispatchJson.domain || !dispatchJson.port) {
    throw new Error(dispatchJson.msg || `WebSocket dispatch failed (${dispatchJson.error})`);
  }

  const wsUrl = `wss://${dispatchJson.domain}:${dispatchJson.port}/api/ws`;

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let settled = false;
    let sequence = '';
    const timer = setTimeout(() => {
      fail(new Error(`WebSocket timeout รอ ${expectKeys.join('/') || 'ack'}`));
    }, timeoutMs);

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      fn();
    };

    const fail = (err: Error) => finish(() => reject(err));
    const ok = (data: Record<string, unknown>) => finish(() => resolve(data));

    const extractExpected = (msg: Record<string, unknown>): Record<string, unknown> | null => {
      const buckets: Record<string, unknown>[] = [];
      if (msg.params && typeof msg.params === 'object') {
        buckets.push(msg.params as Record<string, unknown>);
      }
      if (msg.config && typeof msg.config === 'object') {
        buckets.push(msg.config as Record<string, unknown>);
      }
      buckets.push(msg);
      for (const bucket of buckets) {
        for (const key of expectKeys) {
          const v = bucket[key];
          if (typeof v === 'string' && v.length >= 3) {
            return bucket;
          }
        }
      }
      return null;
    };

    ws.onerror = () => fail(new Error('WebSocket connection error'));

    ws.onopen = () => {
      const ts = Date.now();
      ws.send(
        JSON.stringify({
          action: 'userOnline',
          at: accessToken,
          apikey: selfApikey,
          appid: appId,
          nonce: randomNonce(8),
          ts: Math.floor(ts / 1000),
          userAgent: 'app',
          sequence: String(ts),
          version: 8,
        }),
      );
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string' || event.data === 'pong') return;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }

      // Prefer payload data regardless of sequence (cloud often returns a new sequence).
      if (expectKeys.length > 0) {
        const found = extractExpected(msg);
        if (found) {
          ok(found);
          return;
        }
      }

      // Handshake reply — then send the energy request
      if (!sequence && msg.action !== 'update' && msg.action !== 'sysmsg') {
        if (typeof msg.error === 'number' && msg.error !== 0 && !msg.params && !msg.config) {
          fail(new Error(`WebSocket auth failed (${msg.error})`));
          return;
        }
        if (msg.config || msg.error === 0 || typeof msg.apikey === 'string') {
          sequence = String(Date.now());
          ws.send(
            JSON.stringify({
              action: 'update',
              apikey,
              selfApikey,
              deviceid: deviceId,
              params,
              userAgent: 'app',
              sequence,
            }),
          );
          return;
        }
      }

      if (typeof msg.error === 'number' && msg.error !== 0) {
        const forDevice =
          msg.deviceid == null || msg.deviceid === deviceId || msg.sequence === sequence;
        if (forDevice) {
          if (softFailErrors.includes(msg.error)) {
            return; // keep waiting for data / GET poll
          }
          const reason =
            typeof msg.reason === 'string'
              ? msg.reason
              : typeof msg.msg === 'string'
                ? msg.msg
                : null;
          fail(
            new Error(
              reason ? `API error ${msg.error}: ${reason}` : `API error ${msg.error}`,
            ),
          );
          return;
        }
      }

      if (expectKeys.length === 0 && msg.sequence === sequence && msg.error === 0) {
        ok(msg);
      }
    };
  });
}

/** Optional REST helper host (used elsewhere). */
export function getDispatchHost(region: EwelinkRegion): string {
  return DISPATCH_HOSTS[region];
}
