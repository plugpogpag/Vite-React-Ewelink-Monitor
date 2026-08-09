import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appendWsTraffic,
  clearWsTraffic,
  findDuplicateDSeqEntryIds,
  getWsTrafficSnapshot,
  resetWsTrafficForTests,
  subscribeWsTraffic,
  WS_TRAFFIC_MAX,
  type WsTrafficEntry,
} from '@/utils/ewelinkWsTraffic';

afterEach(() => {
  resetWsTrafficForTests();
});

describe('ewelinkWsTraffic', () => {
  it('appends entries and snapshot returns a copy', () => {
    const a = appendWsTraffic('out', 'ping');
    const b = appendWsTraffic('in', 'pong');
    expect(a.direction).toBe('out');
    expect(a.raw).toBe('ping');
    expect(typeof a.id).toBe('string');
    expect(typeof a.ts).toBe('number');

    const snap = getWsTrafficSnapshot();
    expect(snap).toEqual([a, b]);
    snap.pop();
    expect(getWsTrafficSnapshot()).toHaveLength(2);
  });

  it(`drops oldest when length exceeds ${WS_TRAFFIC_MAX}`, () => {
    for (let i = 0; i < WS_TRAFFIC_MAX + 5; i += 1) {
      appendWsTraffic('in', String(i));
    }
    const snap = getWsTrafficSnapshot();
    expect(snap).toHaveLength(WS_TRAFFIC_MAX);
    expect(snap[0]!.raw).toBe('5');
    expect(snap[snap.length - 1]!.raw).toBe(String(WS_TRAFFIC_MAX + 4));
  });

  it('notifies subscribers on append and clear (null)', () => {
    const listener = vi.fn();
    const unsub = subscribeWsTraffic(listener);
    const entry = appendWsTraffic('in', '{"error":0}');
    expect(listener).toHaveBeenCalledWith(entry);
    clearWsTraffic();
    expect(listener).toHaveBeenCalledWith(null);
    expect(getWsTrafficSnapshot()).toEqual([]);
    unsub();
    appendWsTraffic('out', 'ping');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('findDuplicateDSeqEntryIds', () => {
  function entry(
    id: string,
    direction: WsTrafficEntry['direction'],
    raw: string,
  ): WsTrafficEntry {
    return { id, ts: 1, direction, raw };
  }

  it('marks later inbound frames with the same device d_seq', () => {
    const entries = [
      entry('1', 'in', JSON.stringify({ deviceid: 'pow', d_seq: 10, params: { power: 1 } })),
      entry('2', 'in', JSON.stringify({ deviceid: 'pow', d_seq: 10, params: { power: 2 } })),
      entry('3', 'in', JSON.stringify({ deviceid: 'pow', d_seq: 11, params: { power: 3 } })),
      entry('4', 'out', JSON.stringify({ deviceid: 'pow', d_seq: 10 })),
    ];
    expect([...findDuplicateDSeqEntryIds(entries)]).toEqual(['2']);
  });

  it('tracks d_seq per device independently', () => {
    const entries = [
      entry('a', 'in', JSON.stringify({ deviceid: 'a', d_seq: 1 })),
      entry('b', 'in', JSON.stringify({ deviceid: 'b', d_seq: 1 })),
      entry('a2', 'in', JSON.stringify({ deviceid: 'a', d_seq: 1 })),
    ];
    expect([...findDuplicateDSeqEntryIds(entries)]).toEqual(['a2']);
  });
});
