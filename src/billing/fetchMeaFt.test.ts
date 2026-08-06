import { describe, expect, it } from 'vitest';
import {
  monthKeyToMeaParam,
  parseMeaFtResponse,
  satangToBaht,
} from './fetchMeaFt';

describe('monthKeyToMeaParam', () => {
  it('converts YYYY-MM to MM/YYYY', () => {
    expect(monthKeyToMeaParam('2026-07')).toBe('07/2026');
  });
});

describe('satangToBaht', () => {
  it('converts 16.23 satang to 0.16 baht', () => {
    expect(satangToBaht('16.23')).toBe(0.16);
  });
});

describe('parseMeaFtResponse', () => {
  it('maps known keys and skips TOU', () => {
    const rates = parseMeaFtResponse({
      t1s1Ft: '16.23',
      t1s2Ft: '16.23',
      t2s1voltBelow12Ft: '16.23',
      t2s2voltBelow12Ft: '99.99',
      t8Ft: '16.23',
    });
    expect(rates['1.1']).toBe(0.16);
    expect(rates['1.2']).toBe(0.16);
    expect(rates['2.1.2']).toBe(0.16);
    expect(rates['8']).toBe(0.16);
    expect(rates).not.toHaveProperty('2.2');
  });
});
