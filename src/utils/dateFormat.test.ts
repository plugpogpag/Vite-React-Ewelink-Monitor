import { describe, expect, it } from 'vitest';
import { bangkokMs } from '@/billing/cycle';
import {
  formatBangkokDateTime,
  formatMonthKeyBE,
  formatMonthKeyLongBE,
} from './dateFormat';

describe('formatMonthKeyBE', () => {
  it('shows abbreviated Thai month and BE year', () => {
    expect(formatMonthKeyBE('2026-06')).toBe('มิ.ย. 2569');
    expect(formatMonthKeyLongBE('2026-06')).toMatch(/2569/);
  });
});

describe('formatBangkokDateTime', () => {
  it('shows BE year in Bangkok wall time', () => {
    const ms = bangkokMs(2026, 6, 19, 15, 30);
    const out = formatBangkokDateTime(ms);
    expect(out).toContain('2569');
    expect(out).not.toContain('2026');
  });
});
