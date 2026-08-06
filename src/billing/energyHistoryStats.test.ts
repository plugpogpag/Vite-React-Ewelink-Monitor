import { describe, expect, it } from 'vitest';
import type { PivotedHistoryRow } from './energyHistoryPivot';
import { computeEnergyHistoryStats, deviceSharePercents, rankDeviceTotals } from './energyHistoryStats';

const rows: PivotedHistoryRow[] = [
  {
    key: '1',
    startMs: 1,
    date: '2026/07/29',
    byDevice: { a: 1, b: 2 },
    total: 3,
  },
  {
    key: '2',
    startMs: 2,
    date: '2026/07/30',
    time: '10:00-11:00',
    byDevice: { a: 4, b: 1 },
    total: 5,
  },
];

describe('computeEnergyHistoryStats', () => {
  it('computes total avg peak with label', () => {
    const s = computeEnergyHistoryStats(rows);
    expect(s).toEqual({
      total: 8,
      avg: 4,
      peak: 5,
      peakLabel: '2026/07/30 10:00-11:00',
      count: 2,
    });
  });

  it('returns null for empty', () => {
    expect(computeEnergyHistoryStats([])).toBeNull();
  });
});

describe('rankDeviceTotals', () => {
  it('ranks devices by sum desc', () => {
    expect(rankDeviceTotals(rows, ['a', 'b'])).toEqual([
      { deviceId: 'a', kWh: 5 },
      { deviceId: 'b', kWh: 3 },
    ]);
  });
});

describe('deviceSharePercents', () => {
  it('adds percent share of grand total', () => {
    expect(deviceSharePercents(rows, ['a', 'b'])).toEqual([
      { deviceId: 'a', kWh: 5, percent: 62.5 },
      { deviceId: 'b', kWh: 3, percent: 37.5 },
    ]);
  });

  it('returns 0% when total is 0', () => {
    const empty: PivotedHistoryRow[] = [
      {
        key: 'z',
        startMs: 1,
        date: '2026/07/29',
        byDevice: { a: 0, b: 0 },
        total: 0,
      },
    ];
    expect(deviceSharePercents(empty, ['a', 'b'])).toEqual([
      { deviceId: 'a', kWh: 0, percent: 0 },
      { deviceId: 'b', kWh: 0, percent: 0 },
    ]);
  });
});
