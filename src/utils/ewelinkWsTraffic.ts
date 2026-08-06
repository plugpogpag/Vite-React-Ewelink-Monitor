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
