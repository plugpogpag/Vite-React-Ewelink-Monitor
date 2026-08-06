import { describe, expect, it } from 'vitest';
import {
  buildHoursKwhRows,
  filterHoursKwhRowsByRange,
  hoursKwhHistoryDayBounds,
} from './hoursKwhRows';
import { bangkokMs } from './cycle';

describe('buildHoursKwhRows', () => {
  it('formats eWeLink-style date/time and chronological order', () => {
    // asOf inside 12:00–13:00 Bangkok on 2026-07-30
    const asOf = bangkokMs(2026, 7, 30, 12, 18);
    const rows = buildHoursKwhRows([0.02, 0.1, 0.11], asOf);

    expect(rows).toHaveLength(3);
    // chronological: oldest first
    expect(rows[0]).toMatchObject({
      date: '2026/07/30',
      time: '10:00-11:00',
      consumption: 0.11,
    });
    expect(rows[1]).toMatchObject({
      date: '2026/07/30',
      time: '11:00-12:00',
      consumption: 0.1,
    });
    expect(rows[2]).toMatchObject({
      date: '2026/07/30',
      time: '12:00-13:00',
      consumption: 0.02,
    });
  });

  it('crosses midnight with 00:00 end label', () => {
    const asOf = bangkokMs(2026, 6, 20, 0, 30);
    const rows = buildHoursKwhRows([0.39, 0.43], asOf);
    expect(rows[0]).toMatchObject({
      date: '2026/06/19',
      time: '23:00-00:00',
      consumption: 0.43,
    });
    expect(rows[1]).toMatchObject({
      date: '2026/06/20',
      time: '00:00-01:00',
      consumption: 0.39,
    });
  });
});

describe('filterHoursKwhRowsByRange', () => {
  it('keeps only hours inside half-open billing window', () => {
    const asOf = bangkokMs(2026, 7, 19, 12, 0);
    // Build a few hours ending at asOf
    const all = buildHoursKwhRows([0.1, 0.2, 0.3, 0.4], asOf);
    const startAt = bangkokMs(2026, 7, 19, 10, 0);
    const endAt = bangkokMs(2026, 7, 19, 12, 0);
    const filtered = filterHoursKwhRowsByRange(all, startAt, endAt);
    expect(filtered.map((r) => r.time)).toEqual(['10:00-11:00', '11:00-12:00']);
  });
});

describe('hoursKwhHistoryDayBounds', () => {
  it('allows 31 calendar days inclusive of today', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 0);
    const { minDay, maxDay } = hoursKwhHistoryDayBounds(asOf);
    expect(maxDay.format('YYYY-MM-DD')).toBe('2026-07-30');
    expect(minDay.format('YYYY-MM-DD')).toBe('2026-06-30');
    expect(maxDay.diff(minDay, 'day')).toBe(30);
  });
});
