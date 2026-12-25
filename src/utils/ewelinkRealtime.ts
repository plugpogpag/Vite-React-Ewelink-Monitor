import { getValidAccessToken, resolveUserApikey } from '@/utils/api';
import {
  isAuthHandshakeReply,
  isReplyToCommand,
  parseDevicePushMessage,
} from '@/utils/ewelinkRealtimeParse';
import { getDispatchHost } from '@/utils/ewelinkWs';
import { appendWsTraffic } from '@/utils/ewelinkWsTraffic';

function randomNonce(length = 8): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b! % alphabet.length]!).join('');
}

export type DevicePushHandler = (
  deviceId: string,
  patch: {
    params?: Record<string, unknown>;
    online?: boolean;
    dSeq?: number | string;
  },
) => void;

const AUTH_TIMEOUT_MS = 15_000;
const MAX_RECONNECT_MS = 120_000;
const SEND_TIMEOUT_MS = 8_000;
const READY_WAIT_MS = 10_000;

/** ทุกคำสั่งที่ส่งไป — กันคำตอบของช่องหนึ่งไปปิดคำสั่งของอีกช่องในอุปกรณ์เดียวกัน */
const sentSequences = new Set<string>();

/** Active shared socket after userOnline handshake (popup realtime session). */
let sharedWs: WebSocket | null = null;
let sharedSelfApikey: string | undefined;

export type WsConnectionState = 'idle' | 'connecting' | 'open' | 'closed';

let connectionState: WsConnectionState = 'idle';
const connectionListeners = new Set<(state: WsConnectionState) => void>();

export function getWsConnectionState(): WsConnectionState {
  return connectionState;
}

export function subscribeWsConnectionState(
  listener: (state: WsConnectionState) => void,
): () => void {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

function setConnectionState(next: WsConnectionState) {
  if (connectionState === next) return;
  connectionState = next;
  for (const fn of connectionListeners) fn(next);
}

function sendFrame(ws: WebSocket, data: string): void {
  appendWsTraffic('out', data);
  ws.send(data);
}

async function fetchDispatchGateway(
  region: Awaited<ReturnType<typeof getValidAccessToken>>['region'],
  token: string,
  appId: string,
) {
  const res = await fetch(getDispatchHost(region), {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-CK-Appid': appId,
      'X-CK-Nonce': randomNonce(8),
      'Content-Type': 'application/json',
    },
  });
  const text = (await res.text()).trim();
  if (!text) {
    throw new Error('dispatch empty response');
  }
  if (!text.startsWith('{')) {
    throw new Error(text);
  }
  const dispatchJson = JSON.parse(text) as {
    error: number;
    domain?: string;
    port?: number;
    msg?: string;
  };
  if (dispatchJson.error !== 0 || !dispatchJson.domain || !dispatchJson.port) {
    throw new Error(dispatchJson.msg || `dispatch failed (${dispatchJson.error})`);
  }
  return dispatchJson;
}

/**
 * Open a persistent eWeLink dispatch WebSocket and stream device pushes.
 * Resolves after userOnline handshake succeeds.
 */
export function startEwelinkRealtimeSession(
  onUpdate: DevicePushHandler,
  options: { onClose?: () => void } = {},
): Promise<() => void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let closed = false;
    let ws: WebSocket | null = null;
    let pingInterval: ReturnType<typeof setInterval> | null = null;

    const close = () => {
      if (closed) return;
      closed = true;
      if (pingInterval) clearInterval(pingInterval);
      if (sharedWs === ws) {
        sharedWs = null;
        sharedSelfApikey = undefined;
      }
      try {
        ws?.close();
      } catch {
        /* ignore */
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(authTimer);
      close();
      reject(err);
    };

    const succeed = (disconnect: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(authTimer);
      resolve(disconnect);
    };

    const authTimer = setTimeout(() => {
      fail(new Error('WebSocket auth timeout'));
    }, AUTH_TIMEOUT_MS);

    void (async () => {
      try {
        const { token, region, appId } = await getValidAccessToken();
        const userApikey = await resolveUserApikey();
        const dispatchJson = await fetchDispatchGateway(region, token, appId);

        const wsUrl = `wss://${dispatchJson.domain}:${dispatchJson.port}/api/ws`;
        ws = new WebSocket(wsUrl);
        let authenticated = false;

        ws.onopen = () => {
          const ts = Date.now();
          sendFrame(
            ws!,
            JSON.stringify({
              action: 'userOnline',
              at: token,
              apikey: userApikey,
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
          if (typeof event.data !== 'string') return;
          appendWsTraffic('in', event.data);
          if (event.data === 'pong') return;

          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data) as Record<string, unknown>;
          } catch {
            return;
          }

          if (!authenticated) {
            if (typeof msg.error === 'number' && msg.error !== 0 && !msg.params && !msg.config) {
              fail(new Error(`WebSocket auth failed (${msg.error})`));
              return;
            }
            if (isAuthHandshakeReply(msg)) {
              authenticated = true;
              sharedWs = ws;
              sharedSelfApikey = userApikey;
              console.log('[realtime] authenticated');
              pingInterval = setInterval(() => {
                if (ws?.readyState === WebSocket.OPEN) sendFrame(ws, 'ping');
              }, 50_000);
              succeed(close);
            }
            return;
          }

          const push = parseDevicePushMessage(msg);
          if (push) {
            onUpdate(push.deviceId, {
              params: push.params,
              online: push.online,
              dSeq: push.dSeq,
            });
          }
        };

        ws.onerror = () => {
          if (!settled) fail(new Error('WebSocket connection error'));
          else close();
        };

        ws.onclose = () => {
          options.onClose?.();
          close();
        };
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)));
      }
    })();
  });
}

const subscribers = new Set<DevicePushHandler>();
let sessionPromise: Promise<void> | null = null;
let disconnectWs: (() => void) | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectDelayMs = 8_000;

function notifySubscribers(
  deviceId: string,
  patch: { params?: Record<string, unknown>; online?: boolean },
) {
  for (const fn of subscribers) fn(deviceId, patch);
}

function scheduleReconnect() {
  if (reconnectTimer || subscribers.size === 0) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    sessionPromise = null;
    disconnectWs = null;
    void openSharedSession();
  }, reconnectDelayMs);
}

async function openSharedSession() {
  if (sessionPromise || subscribers.size === 0) return;

  setConnectionState('connecting');

  sessionPromise = startEwelinkRealtimeSession(notifySubscribers, {
    onClose: () => {
      disconnectWs = null;
      sessionPromise = null;
      setConnectionState('closed');
      scheduleReconnect();
    },
  })
    .then((disconnect) => {
      if (subscribers.size === 0) {
        disconnect();
        disconnectWs = null;
        sessionPromise = null;
        return;
      }
      disconnectWs = disconnect;
      reconnectDelayMs = 8_000;
      setConnectionState('open');
      console.log('[realtime] WebSocket ready');
    })
    .catch((err) => {
      sessionPromise = null;
      if (subscribers.size === 0) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('invoke too fast')) {
        reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_MS);
      }
      console.warn('[realtime] connect failed', msg);
      setConnectionState('closed');
      scheduleReconnect();
    });
}

async function waitForSharedWs(timeoutMs: number): Promise<WebSocket> {
  if (subscribers.size === 0) {
    throw new Error('WebSocket realtime ยังไม่ได้เชื่อมต่อ');
  }
  void openSharedSession();
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (sharedWs?.readyState === WebSocket.OPEN) return sharedWs;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('WebSocket ยังไม่พร้อม');
}

/**
 * Send device control (`action: update`) on the shared realtime WebSocket.
 * Requires an active subscribeEwelinkRealtime session (popup devices tab).
 */
export async function sendEwelinkDeviceUpdate(options: {
  deviceId: string;
  deviceApikey: string;
  params: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<void> {
  const timeoutMs = options.timeoutMs ?? SEND_TIMEOUT_MS;
  const ws = await waitForSharedWs(Math.max(timeoutMs, READY_WAIT_MS));
  let sequence = String(Date.now());
  while (sentSequences.has(sequence)) sequence = String(Number(sequence) + 1);
  sentSequences.add(sequence);
  const command = { sequence, deviceId: options.deviceId, params: options.params };
  const selfApikey = sharedSelfApikey ?? options.deviceApikey;

  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.removeEventListener('message', onMessage);
      fn();
    };

    const timer = setTimeout(() => {
      finish(() => reject(new Error('WebSocket timeout สั่งอุปกรณ์')));
    }, timeoutMs);

    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string' || event.data === 'pong') return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }

      if (!isReplyToCommand(msg, command, sentSequences)) return;

      if (typeof msg.error === 'number' && msg.error !== 0) {
        const reason =
          typeof msg.reason === 'string'
            ? msg.reason
            : typeof msg.msg === 'string'
              ? msg.msg
              : null;
        finish(() =>
          reject(
            new Error(
              reason ? `API error ${msg.error}: ${reason}` : `API error ${msg.error}`,
            ),
          ),
        );
        return;
      }

      if (msg.error === 0 || msg.error === undefined) {
        // Prefer explicit ack; also accept device update echo without error.
        if (msg.sequence === sequence || msg.params || msg.config) {
          finish(() => resolve());
        }
      }
    };

    ws.addEventListener('message', onMessage);
    try {
      sendFrame(
        ws,
        JSON.stringify({
          action: 'update',
          apikey: options.deviceApikey,
          selfApikey,
          deviceid: options.deviceId,
          params: options.params,
          userAgent: 'app',
          sequence,
        }),
      );
    } catch (err) {
      finish(() => reject(err instanceof Error ? err : new Error(String(err))));
    }
  });
}

/**
 * Share one WebSocket across popup listeners. Disconnects when last subscriber leaves.
 */
export function subscribeEwelinkRealtime(onUpdate: DevicePushHandler): () => void {
  subscribers.add(onUpdate);
  void openSharedSession();
  return () => {
    subscribers.delete(onUpdate);
    if (subscribers.size === 0) {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      disconnectWs?.();
      disconnectWs = null;
      sessionPromise = null;
      reconnectDelayMs = 8_000;
      setConnectionState('idle');
    }
  };
}
