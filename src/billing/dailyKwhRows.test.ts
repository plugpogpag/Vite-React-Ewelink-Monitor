import { describe, expect, it } from 'vitest';
import {
  buildDailyKwhRows,
  buildDailyKwhRowsFromHourly,
  filterDailyKwhRowsByDateRange,
} from './dailyKwhRows';
import { bangkokMs } from './cycle';

describe('buildDailyKwhRows', () => {
  it('maps newest-first API order to oldest-first rows with YYYY/MM/DD', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 18);
    const rows = buildDailyKwhRows([2.87, 7.81, 6.36], asOf);

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      date: '2026/07/28',
      consumption: 6.36,
    });
    expect(rows[1]).toMatchObject({
      date: '2026/07/29',
      consumption: 7.81,
    });
    expect(rows[2]).toMatchObject({
      date: '2026/07/30',
      consumption: 2.87,
    });
    expect(rows[2]!.dayStartMs).toBe(bangkokMs(2026, 7, 30, 0, 0));
  });

  it('crosses month boundary', () => {
    const asOf = bangkokMs(2026, 7, 1, 8, 0);
    const rows = buildDailyKwhRows([1, 2], asOf);
    expect(rows[0]).toMatchObject({ date: '2026/06/30', consumption: 2 });
    expect(rows[1]).toMatchObject({ date: '2026/07/01', consumption: 1 });
  });
});

describe('buildDailyKwhRowsFromHourly', () => {
  it('sums hours into calendar days', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 18);
    // 13 hours today (index 0..12) + 24 hours yesterday
    const hourly = [0.02, 0.1, 0.11, 0.08, 0.07, 0.19, 0.25, 0.26, 0.3, 0.31, 0.32, 0.4, 0.46].concat(
      Array(24).fill(0.1),
    );
    const rows = buildDailyKwhRowsFromHourly(hourly, asOf);

    expect(rows).toHaveLength(2);
    expect(rows[0]!.date).toBe('2026/07/29');
    expect(rows[0]!.consumption).toBeCloseTo(2.4, 5);
    expect(rows[1]!.date).toBe('2026/07/30');
    expect(rows[1]!.consumption).toBeCloseTo(2.87, 5);
  });
});

describe('filterDailyKwhRowsByDateRange', () => {
  it('includes both range ends (calendar days)', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 0);
    const rows = buildDailyKwhRows([1, 2, 3, 4, 5], asOf);
    const start = bangkokMs(2026, 7, 27, 0, 0);
    const end = bangkokMs(2026, 7, 29, 0, 0);
    const filtered = filterDailyKwhRowsByDateRange(rows, start, end);
    expect(filtered.map((r) => r.date)).toEqual([
      '2026/07/27',
      '2026/07/28',
      '2026/07/29',
    ]);
  });

  it('returns empty when end day is before start day', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 0);
    const rows = buildDailyKwhRows([1, 2], asOf);
    expect(
      filterDailyKwhRowsByDateRange(
        rows,
        bangkokMs(2026, 7, 30, 0, 0),
        bangkokMs(2026, 7, 29, 0, 0),
      ),
    ).toEqual([]);
  });
});
