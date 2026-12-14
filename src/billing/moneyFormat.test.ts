import { describe, expect, it } from 'vitest';
import { formatBaht, formatFtRate, formatKwh, formatNumber, formatPercent, kwhSharePercent } from './moneyFormat';

describe('formatBaht', () => {
  it('formats pre-rounded baht', () => {
    expect(formatBaht(480.43)).toBe('480.43');
    expect(formatBaht(8.19)).toBe('8.19');
  });
});

describe('formatKwh', () => {
  it('formats to 2 decimal places', () => {
    expect(formatKwh(25.11119)).toBe('25.11');
    expect(formatKwh(120.5)).toBe('120.50');
  });
});

describe('formatFtRate', () => {
  it('formats Ft rate to 2 decimal places', () => {
    expect(formatFtRate(0.1623)).toBe('0.16');
    expect(formatFtRate(0.2)).toBe('0.20');
  });
});

describe('formatPercent', () => {
  it('formats one decimal place with a percent sign', () => {
    expect(formatPercent(62.5)).toBe('62.5%');
    expect(formatPercent(0)).toBe('0.0%');
  });
});

describe('kwhSharePercent', () => {
  it('returns 0 when total is 0', () => {
    expect(kwhSharePercent(10, 0)).toBe(0);
  });

  it('returns share of total', () => {
    expect(kwhSharePercent(60, 100)).toBe(60);
  });
});

describe('formatNumber', () => {
  it('formats meter readings to 2 decimal places', () => {
    expect(formatNumber(231.456)).toBe('231.46');
    expect(formatNumber(12)).toBe('12.00');
  });
});
