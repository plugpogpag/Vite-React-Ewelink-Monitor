import { describe, expect, it } from 'vitest';
import { bangkokMs, buildDefaultCycle, inHalfOpen, nextCycleFromPrevious } from './cycle';
import { DEFAULT_CYCLE_TEMPLATE } from './types';

describe('bangkokMs', () => {
  it('parses Asia/Bangkok wall time', () => {
    expect(bangkokMs(2026, 1, 19, 15, 40)).toBe(Date.parse('2026-01-19T15:40:00+07:00'));
  });
});

describe('inHalfOpen', () => {
  it('includes start, excludes end', () => {
    expect(inHalfOpen(10, 20, 10)).toBe(true);
    expect(inHalfOpen(10, 20, 19)).toBe(true);
    expect(inHalfOpen(10, 20, 20)).toBe(false);
  });
});

describe('buildDefaultCycle', () => {
  it('builds Jan→Feb window in Asia/Bangkok (midnight day boundaries)', () => {
    const cycle = buildDefaultCycle({ year: 2026, month: 1 }, DEFAULT_CYCLE_TEMPLATE);
    expect(cycle.startAt).toBe(Date.parse('2026-01-19T00:00:00+07:00'));
    expect(cycle.endAt).toBe(Date.parse('2026-02-19T00:00:00+07:00'));
    expect(cycle.status).toBe('pending');
  });
});

describe('nextCycleFromPrevious', () => {
  it('builds Feb→Mar from Jan→Feb cycle', () => {
    const prev = buildDefaultCycle({ year: 2026, month: 1 });
    const next = nextCycleFromPrevious(prev);
    expect(next.startAt).toBe(Date.parse('2026-02-19T00:00:00+07:00'));
    expect(next.endAt).toBe(Date.parse('2026-03-19T00:00:00+07:00'));
  });
});
