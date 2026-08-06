import { describe, expect, it } from 'vitest';
import {
  buildMeterDisplayRows,
  formatMeterParamText,
  isEnergyKwhKey,
  rssiColor,
  scaleMeterNumber,
} from '@/utils/meterDisplay';
import { tokens } from '@/theme/theme';

describe('scaleMeterNumber', () => {
  it('divides POWCT centi-units by 100', () => {
    expect(scaleMeterNumber('current', 41)).toBeCloseTo(0.41);
    expect(scaleMeterNumber('power', 3516)).toBeCloseTo(35.16);
    expect(scaleMeterNumber('voltage', 21632)).toBeCloseTo(216.32);
    expect(scaleMeterNumber('dayKwh', 92)).toBeCloseTo(0.92);
    expect(scaleMeterNumber('monthKwh', 506)).toBeCloseTo(5.06);
    expect(scaleMeterNumber('yesterdayKwh', 121)).toBeCloseTo(1.21);
  });

  it('does not scale rssi', () => {
    expect(scaleMeterNumber('rssi', -52)).toBe(-52);
  });

  it('does not double-scale already-float readings', () => {
    expect(scaleMeterNumber('power', 35.16)).toBeCloseTo(35.16);
    expect(scaleMeterNumber('current', 0.41)).toBeCloseTo(0.41);
  });

  it('does not scale non energy kwhMode-like keys', () => {
    expect(scaleMeterNumber('kwhMode', 2)).toBe(2);
  });
});

describe('isEnergyKwhKey', () => {
  it('matches totals by suffix, not substring', () => {
    expect(isEnergyKwhKey('dayKwh')).toBe(true);
    expect(isEnergyKwhKey('extraKwh')).toBe(true);
    expect(isEnergyKwhKey('kwhMode')).toBe(false);
    expect(isEnergyKwhKey('enableKwhFlag')).toBe(false);
  });
});

describe('formatMeterParamText', () => {
  it('appends units', () => {
    expect(formatMeterParamText('power', 3516)).toBe('35.16 W');
    expect(formatMeterParamText('voltage', 21632)).toBe('216.32 V');
    expect(formatMeterParamText('current', 41)).toBe('0.41 A');
    expect(formatMeterParamText('dayKwh', 92)).toBe('0.92 kWh');
    expect(formatMeterParamText('rssi', -52)).toBe('-52 dBm');
    expect(formatMeterParamText('fwVersion', '1.3.1')).toBe('1.3.1');
  });

  it('scales numeric strings for meter keys', () => {
    expect(formatMeterParamText('power', '3516')).toBe('35.16 W');
    expect(formatMeterParamText('rssi', '-52')).toBe('-52 dBm');
  });

  it('hides object payloads', () => {
    expect(formatMeterParamText('getHoursKwh', { start: 0, end: 715 })).toBeNull();
  });
});

describe('rssiColor', () => {
  it('maps strength bands', () => {
    expect(rssiColor(-40)).toBe(tokens.brand.success);
    expect(rssiColor(-60)).toBe(tokens.brand.accent);
    expect(rssiColor(-80)).toBe(tokens.brand.emphasis);
  });
});

describe('buildMeterDisplayRows', () => {
  it('scales, orders, hides getHoursKwh, colors rssi', () => {
    const rows = buildMeterDisplayRows({
      getHoursKwh: { start: 0, end: 715 },
      fwVersion: '1.3.1',
      rssi: -52,
      dayKwh: 92,
      power: 3516,
      voltage: 21632,
      current: 41,
      monthKwh: 506,
      yesterdayKwh: 121,
      kwhMode: 1,
    });
    expect(rows.map((r) => r.key)).toEqual([
      'power',
      'voltage',
      'current',
      'dayKwh',
      'yesterdayKwh',
      'monthKwh',
      'rssi',
      'fwVersion',
    ]);
    expect(rows.find((r) => r.key === 'power')?.text).toBe('35.16 W');
    expect(rows.find((r) => r.key === 'rssi')?.color).toBe(tokens.brand.accent);
    expect(rows.some((r) => r.key === 'getHoursKwh')).toBe(false);
    expect(rows.some((r) => r.key === 'kwhMode')).toBe(false);
  });
});
