export type WsTrafficDirection = 'in' | 'out';

export type WsTrafficEntry = {
  id: string;
  ts: number;
  direction: WsTrafficDirection;
  raw: string;
};

export const WS_TRAFFIC_MAX = 150;

type TrafficListener = (entry: WsTrafficEntry | null) => void;

let seq = 0;
const buffer: WsTrafficEntry[] = [];
const listeners = new Set<TrafficListener>();

function notify(entry: WsTrafficEntry | null) {
  for (const fn of listeners) fn(entry);
}

export function appendWsTraffic(
  direction: WsTrafficDirection,
  raw: string,
): WsTrafficEntry {
  seq += 1;
  const entry: WsTrafficEntry = {
    id: String(seq),
    ts: Date.now(),
    direction,
    raw,
  };
  buffer.push(entry);
  if (buffer.length > WS_TRAFFIC_MAX) {
    buffer.splice(0, buffer.length - WS_TRAFFIC_MAX);
  }
  notify(entry);
  return entry;
}

export function getWsTrafficSnapshot(): WsTrafficEntry[] {
  return buffer.slice();
}

export function clearWsTraffic(): void {
  buffer.length = 0;
  notify(null);
}

export function subscribeWsTraffic(listener: TrafficListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper — empties buffer and listener set. */
export function resetWsTrafficForTests(): void {
  buffer.length = 0;
  listeners.clear();
  seq = 0;
}

function readInboundDeviceSeq(raw: string): {
  deviceId: string;
  dSeq: string;
} | null {
  try {
    const msg = JSON.parse(raw) as Record<string, unknown>;
    if (!msg || typeof msg !== 'object') return null;
    const deviceId =
      typeof msg.deviceid === 'string'
        ? msg.deviceid
        : typeof msg.deviceId === 'string'
          ? msg.deviceId
          : null;
    const dSeq = msg.d_seq;
    if (!deviceId) return null;
    if (typeof dSeq === 'number' && Number.isFinite(dSeq)) {
      return { deviceId, dSeq: String(dSeq) };
    }
    if (typeof dSeq === 'string' && dSeq.trim() !== '') {
      return { deviceId, dSeq };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Entry ids whose inbound top-level `d_seq` matches the previous inbound
 * report for the same device (still kept in the log for debugging).
 */
export function findDuplicateDSeqEntryIds(entries: WsTrafficEntry[]): Set<string> {
  const lastByDevice = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const entry of entries) {
    if (entry.direction !== 'in') continue;
    const parsed = readInboundDeviceSeq(entry.raw);
    if (!parsed) continue;
    if (lastByDevice.get(parsed.deviceId) === parsed.dSeq) {
      duplicates.add(entry.id);
    } else {
      lastByDevice.set(parsed.deviceId, parsed.dSeq);
    }
  }
  return duplicates;
}
