import { describe, expect, it } from 'vitest';
import { parseHundredDaysKwhData } from './parseHundredDays';
import { parseHoursKwhData } from './parseHoursKwh';
import { sumProratedDailyKwh } from './prorateDaily';
import { sumProratedHourlyKwh } from './prorateHourly';
import { bangkokMs } from './cycle';

describe('parseHundredDaysKwhData', () => {
  it('decodes CoolKit examples', () => {
    // 25.11, 25.31 → 190101190301
    const days = parseHundredDaysKwhData('190101190301');
    expect(days[0]).toBeCloseTo(25.11, 5);
    expect(days[1]).toBeCloseTo(25.31, 5);
  });

  it('decodes 0.44 and 1.23', () => {
    expect(parseHundredDaysKwhData('000404')[0]).toBeCloseTo(0.44, 5);
    expect(parseHundredDaysKwhData('010203')[0]).toBeCloseTo(1.23, 5);
  });
});

describe('parseHoursKwhData', () => {
  it('decodes POWR3 3-char hourly samples', () => {
    // 1.05 + 10.99
    const hours = parseHoursKwhData('105a99');
    expect(hours[0]).toBeCloseTo(1.05, 5);
    expect(hours[1]).toBeCloseTo(10.99, 5);
  });

  it('decodes POWCT 4-char hourly samples (744h payload shape)', () => {
    // Real POWCT prefix: 0.02, 0.10, 0.11, 0.08, 0.07
    const prefix = '00020010001100080007';
    const hex = prefix + '0000'.repeat(24 - 5);
    const hours = parseHoursKwhData(hex);
    expect(hours[0]).toBeCloseTo(0.02, 5);
    expect(hours[1]).toBeCloseTo(0.1, 5);
    expect(hours[2]).toBeCloseTo(0.11, 5);
    expect(hours[3]).toBeCloseTo(0.08, 5);
    expect(hours[4]).toBeCloseTo(0.07, 5);
    expect(hours).toHaveLength(24);
  });

  it('prefers 4-char when length is also divisible by 3 (60 / 72)', () => {
    // Regression: old heuristic picked 3-char for these lengths and turned
    // `0005` into 0.50 / 5.00 instead of 0.05.
    const hex60 = '000000020004000300100004000300170007000500050005000500050005';
    expect(hex60).toHaveLength(60);
    const h60 = parseHoursKwhData(hex60);
    expect(h60).toHaveLength(15);
    expect(h60[0]).toBeCloseTo(0, 5);
    expect(h60[1]).toBeCloseTo(0.02, 5);
    expect(h60[9]).toBeCloseTo(0.05, 5);
    expect(h60[14]).toBeCloseTo(0.05, 5);

    const hex72 =
      '000100030006000200020004000300100004000300170007000500050005000500050005';
    expect(hex72).toHaveLength(72);
    const h72 = parseHoursKwhData(hex72);
    expect(h72).toHaveLength(18);
    expect(h72[0]).toBeCloseTo(0.01, 5);
    expect(h72[17]).toBeCloseTo(0.05, 5);
  });

  it('maps index 0 as current hour then backwards by day', () => {
    // 24 hours of 0.01 each for "today", then 24 of 0.02 for "yesterday"
    const today = '0001'.repeat(24);
    const yesterday = '0002'.repeat(24);
    const hours = parseHoursKwhData(today + yesterday);
    expect(hours).toHaveLength(48);
    expect(hours.slice(0, 24).every((v) => v === 0.01)).toBe(true);
    expect(hours.slice(24, 48).every((v) => v === 0.02)).toBe(true);
  });
});

describe('sumProratedHourlyKwh', () => {
  it('sums full hours in range', () => {
    const asOf = bangkokMs(2026, 2, 19, 15, 30);
    // hour0 = 15:00–16:00 Bangkok on Feb 19
    const hourly = [2, 3, 4];
    const start = bangkokMs(2026, 2, 19, 13, 0);
    const end = bangkokMs(2026, 2, 19, 16, 0);
    // hours index0 (15–16)=2, index1 (14–15)=3, index2 (13–14)=4 → total 9
    expect(sumProratedHourlyKwh(hourly, start, end, asOf)).toBeCloseTo(9, 5);
  });
});

describe('sumProratedDailyKwh', () => {
  it('prorates first/last day by hours', () => {
    // asOf = 2026-02-19 Bangkok "today" for index 0
    const asOf = bangkokMs(2026, 2, 19, 12, 0);
    // Only today has 24 kWh → 1 kWh/hour
    const daily = [24];
    const start = bangkokMs(2026, 2, 19, 15, 40);
    const end = bangkokMs(2026, 2, 19, 18, 40); // 3 hours
    expect(sumProratedDailyKwh(daily, start, end, asOf)).toBeCloseTo(3, 5);
  });

  it('sums full middle days', () => {
    const asOf = bangkokMs(2026, 2, 20, 12, 0);
    // index0=Feb20, index1=Feb19
    const daily = [10, 20];
    const start = bangkokMs(2026, 2, 19, 0, 0);
    const end = bangkokMs(2026, 2, 20, 0, 0);
    expect(sumProratedDailyKwh(daily, start, end, asOf)).toBeCloseTo(20, 5);
  });
});
