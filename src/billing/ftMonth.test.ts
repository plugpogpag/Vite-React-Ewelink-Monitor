import { describe, expect, it } from 'vitest';
import { bangkokMs } from './cycle';
import { describeFtMonthForCycle, ftMonthKeyForCycle, ftMonthKeyFromMs } from './ftMonth';

describe('ftMonthKeyFromMs', () => {
  it('uses Bangkok calendar month', () => {
    // 2026-06-19 15:30 +07
    expect(ftMonthKeyFromMs(bangkokMs(2026, 6, 19, 15, 30))).toBe('2026-06');
  });
});

describe('ftMonthKeyForCycle', () => {
  it('picks end month for cross-month cycle', () => {
    const cycle = {
      startAt: bangkokMs(2026, 5, 19, 15, 40),
      endAt: bangkokMs(2026, 6, 19, 15, 30),
    };
    expect(ftMonthKeyForCycle(cycle)).toBe('2026-06');
    expect(describeFtMonthForCycle(cycle)).toContain('มิ.ย. 2569');
  });
});
