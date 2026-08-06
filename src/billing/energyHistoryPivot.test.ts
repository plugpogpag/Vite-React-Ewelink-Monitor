import { describe, expect, it } from 'vitest';
import { bangkokMs } from './cycle';
import {
  pivotDailyHistoryFromHourly,
  pivotHourlyHistory,
  type DeviceHourSeries,
} from './energyHistoryPivot';
import type { HoursKwhRow } from './hoursKwhRows';

function hourRow(startMs: number, consumption: number): HoursKwhRow {
  return {
    key: `${startMs}`,
    startMs,
    date: '2026/07/30',
    time: '10:00-11:00',
    consumption,
  };
}

describe('pivotHourlyHistory', () => {
  it('outer-joins on startMs across unequal buffers', () => {
    const t0 = bangkokMs(2026, 7, 30, 10, 0);
    const t1 = bangkokMs(2026, 7, 30, 11, 0);
    const series: DeviceHourSeries[] = [
      { deviceId: 'a', rows: [hourRow(t0, 1), hourRow(t1, 2)] },
      { deviceId: 'b', rows: [hourRow(t1, 3)] },
    ];
    const rows = pivotHourlyHistory(series, t0, t1 + 3600_000);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.byDevice).toEqual({ a: 1, b: 0 });
    expect(rows[1]!.byDevice).toEqual({ a: 2, b: 3 });
    expect(rows[1]!.total).toBe(5);
  });
});

describe('pivotDailyHistoryFromHourly', () => {
  it('sums hours per Bangkok day per device', () => {
    const d0h0 = bangkokMs(2026, 7, 29, 23, 0);
    const d1h0 = bangkokMs(2026, 7, 30, 0, 0);
    const d1h1 = bangkokMs(2026, 7, 30, 1, 0);
    const day0 = bangkokMs(2026, 7, 29, 0, 0);
    const day1 = bangkokMs(2026, 7, 30, 0, 0);
    const series: DeviceHourSeries[] = [
      {
        deviceId: 'a',
        rows: [hourRow(d0h0, 0.5), hourRow(d1h0, 0.1), hourRow(d1h1, 0.2)],
      },
      { deviceId: 'b', rows: [hourRow(d1h0, 1)] },
    ];
    const rows = pivotDailyHistoryFromHourly(series, day0, day1);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.byDevice.a).toBeCloseTo(0.5, 5);
    expect(rows[0]!.byDevice.b).toBe(0);
    expect(rows[1]!.byDevice.a).toBeCloseTo(0.3, 5);
    expect(rows[1]!.byDevice.b).toBe(1);
    expect(rows[1]!.total).toBeCloseTo(1.3, 5);
  });
});
