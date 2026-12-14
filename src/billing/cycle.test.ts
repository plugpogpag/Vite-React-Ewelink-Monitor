import { describe, expect, it } from 'vitest';
import {
  bangkokMs,
  buildDefaultCycle,
  inHalfOpen,
  nextCycleFromPrevious,
  withCycleClockTimes,
} from './cycle';
import { DEFAULT_CYCLE_TEMPLATE } from './types';

describe('bangkokMs', () => {
  it('parses Asia/Bangkok wall time', () => {
    expect(bangkokMs(2026, 1, 19, 15, 40)).toBe(Date.parse('2026-01-19T15:40:00+07:00'));
  });

  it('parses seconds when given', () => {
    expect(bangkokMs(2026, 1, 19, 23, 59, 59)).toBe(Date.parse('2026-01-19T23:59:59+07:00'));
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
  it('builds Jan→Feb window in Asia/Bangkok (17:00:00 start and end)', () => {
    const cycle = buildDefaultCycle({ year: 2026, month: 1 }, DEFAULT_CYCLE_TEMPLATE);
    expect(cycle.startAt).toBe(Date.parse('2026-01-19T17:00:00+07:00'));
    expect(cycle.endAt).toBe(Date.parse('2026-02-19T17:00:00+07:00'));
    expect(cycle.status).toBe('pending');
  });

  it('includes 17:00-18:00 on start day and 16:00-17:00 on end day', () => {
    const cycle = buildDefaultCycle({ year: 2026, month: 1 }, DEFAULT_CYCLE_TEMPLATE);
    expect(inHalfOpen(cycle.startAt, cycle.endAt, Date.parse('2026-01-19T17:00:00+07:00'))).toBe(true);
    expect(inHalfOpen(cycle.startAt, cycle.endAt, Date.parse('2026-02-19T16:00:00+07:00'))).toBe(true);
    expect(inHalfOpen(cycle.startAt, cycle.endAt, Date.parse('2026-02-19T17:00:00+07:00'))).toBe(false);
  });
});

describe('nextCycleFromPrevious', () => {
  it('builds Feb→Mar from Jan→Feb cycle', () => {
    const prev = buildDefaultCycle({ year: 2026, month: 1 });
    const next = nextCycleFromPrevious(prev);
    expect(next.startAt).toBe(Date.parse('2026-02-19T17:00:00+07:00'));
    expect(next.endAt).toBe(Date.parse('2026-03-19T17:00:00+07:00'));
  });
});

describe('withCycleClockTimes', () => {
  it('snaps midnight bounds to 17:00:00 on the same calendar days', () => {
    const snapped = withCycleClockTimes({
      id: 'cycle-old',
      startAt: Date.parse('2026-01-19T00:00:00+07:00'),
      endAt: Date.parse('2026-02-19T00:00:00+07:00'),
      status: 'pending',
    });
    expect(snapped.startAt).toBe(Date.parse('2026-01-19T17:00:00+07:00'));
    expect(snapped.endAt).toBe(Date.parse('2026-02-19T17:00:00+07:00'));
  });

  it('bumps same-day end by 24h so end stays 17:00:00', () => {
    const snapped = withCycleClockTimes({
      id: 'cycle-same',
      startAt: Date.parse('2026-01-19T00:00:00+07:00'),
      endAt: Date.parse('2026-01-19T00:00:00+07:00'),
      status: 'pending',
    });
    expect(snapped.startAt).toBe(Date.parse('2026-01-19T17:00:00+07:00'));
    expect(snapped.endAt).toBe(Date.parse('2026-01-20T17:00:00+07:00'));
  });
});

describe('buildDefaultCycle clock times', () => {
  it('uses 17:00:00 even when template hours are midnight', () => {
    const cycle = buildDefaultCycle(
      { year: 2026, month: 1 },
      { dayOfMonth: 19, startHour: 0, startMinute: 0, endHour: 0, endMinute: 0 },
    );
    expect(cycle.startAt).toBe(Date.parse('2026-01-19T17:00:00+07:00'));
    expect(cycle.endAt).toBe(Date.parse('2026-02-19T17:00:00+07:00'));
  });
});
