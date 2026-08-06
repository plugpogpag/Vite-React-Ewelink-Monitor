import { describe, expect, it } from 'vitest';
import { roundBaht, roundKwh, satangToBaht, sumBaht, sumKwh } from './money';

describe('roundBaht', () => {
  it('rounds to 2 decimals (half up)', () => {
    expect(roundBaht(1.005)).toBe(1.01);
    expect(roundBaht(8.19)).toBe(8.19);
    expect(roundBaht('2.3488')).toBe(2.35);
  });
});

describe('roundKwh', () => {
  it('rounds to 2 decimals', () => {
    expect(roundKwh(25.111111)).toBe(25.11);
    expect(roundKwh('3.14159265')).toBe(3.14);
  });
});

describe('satangToBaht', () => {
  it('converts 16.23 satang to 0.16 baht', () => {
    expect(satangToBaht('16.23')).toBe(0.16);
  });
});

describe('sumBaht / sumKwh', () => {
  it('sums without float drift', () => {
    expect(sumBaht([0.1, 0.2])).toBe(0.3);
    expect(sumKwh([25.11, 25.31])).toBe(50.42);
  });
});
