import { describe, expect, it } from 'vitest';
import { bangkokMs } from './cycle';
import { combineHourlyAndDailyKwh, hourlyBufferStartMs } from './combineEnergy';

describe('hourlyBufferStartMs', () => {
  it('maps newest-first length to oldest hour start', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 30);
    const start = hourlyBufferStartMs(3, asOf);
    expect(start).toBe(bangkokMs(2026, 7, 30, 10, 0));
  });
});

describe('combineHourlyAndDailyKwh', () => {
  it('uses hours only when buffer covers the whole cycle', () => {
    const asOf = bangkokMs(2026, 7, 19, 12, 0);
    // 48 hours of 1 kWh each, covering back to Jul 17 12:00
    const hourly = Array.from({ length: 48 }, () => 1);
    const start = bangkokMs(2026, 7, 18, 0, 0);
    const end = bangkokMs(2026, 7, 19, 0, 0);
    const result = combineHourlyAndDailyKwh({
      hourlyKwh: hourly,
      startAt: start,
      endAt: end,
      asOfMs: asOf,
    });
    expect(result.source).toBe('hours');
    expect(result.incomplete).toBe(false);
    expect(result.kWh).toBe(24);
  });

  it('fills pre-buffer gap with daily kWh (no double count)', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 30);
    // hour0 = Jul 30 12:00; 24 samples → oldest Jul 29 13:00
    const hourly = Array.from({ length: 24 }, () => 1);
    const daily = Array.from({ length: 40 }, (_, i) => (i === 0 ? 10 : 20));
    const start = bangkokMs(2026, 7, 28, 0, 0);
    const end = bangkokMs(2026, 7, 30, 13, 0); // include hour 12:00–13:00

    const hoursOnly = combineHourlyAndDailyKwh({
      hourlyKwh: hourly,
      startAt: start,
      endAt: end,
      asOfMs: asOf,
    });
    expect(hoursOnly.incomplete).toBe(true);
    expect(hoursOnly.kWh).toBe(24); // Jul 29 13:00 → Jul 30 13:00

    const hybrid = combineHourlyAndDailyKwh({
      hourlyKwh: hourly,
      dailyKwh: daily,
      startAt: start,
      endAt: end,
      asOfMs: asOf,
    });
    expect(hybrid.source).toBe('hours+days');
    // Gap Jul 28 00:00 → Jul 29 13:00 = 20 + 13/24*20; hours = 24
    expect(hybrid.kWh).toBeCloseTo(20 + (13 / 24) * 20 + 24, 2);
    expect(hybrid.incomplete).toBe(false);
  });
});
