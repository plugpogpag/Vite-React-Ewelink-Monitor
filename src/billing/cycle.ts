import type { BillingCycle, CycleAnchor, CycleTemplate } from './types';
import { DEFAULT_CYCLE_TEMPLATE } from './types';

const BANGKOK_OFFSET = '+07:00';

/** Half-open: start <= t < end */
export function inHalfOpen(startAt: number, endAt: number, t: number): boolean {
  return t >= startAt && t < endAt;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Build ms for local Bangkok wall time without dayjs-timezone plugin. */
export function bangkokMs(
  year: number,
  month1to12: number,
  day: number,
  hour: number,
  minute: number,
): number {
  const iso = `${year}-${pad2(month1to12)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:00${BANGKOK_OFFSET}`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid Bangkok datetime: ${iso}`);
  }
  return ms;
}

function addMonths(year: number, month1to12: number, delta: number): { year: number; month: number } {
  const idx = year * 12 + (month1to12 - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function buildDefaultCycle(
  anchor: CycleAnchor,
  template: CycleTemplate = DEFAULT_CYCLE_TEMPLATE,
): BillingCycle {
  const startAt = bangkokMs(
    anchor.year,
    anchor.month,
    template.dayOfMonth,
    template.startHour,
    template.startMinute,
  );
  const endMonth = addMonths(anchor.year, anchor.month, 1);
  const endAt = bangkokMs(
    endMonth.year,
    endMonth.month,
    template.dayOfMonth,
    template.endHour,
    template.endMinute,
  );
  return {
    id: `cycle-${startAt}`,
    startAt,
    endAt,
    status: 'pending',
  };
}

export function nextCycleFromPrevious(
  prev: BillingCycle,
  template: CycleTemplate = DEFAULT_CYCLE_TEMPLATE,
): BillingCycle {
  // Previous end is day 19 00:00; next start is same calendar day 00:00 → use end month as next start month
  const endDate = new Date(prev.endAt);
  // Interpret end instant in +07 by formatting parts from UTC+7 offset
  const shifted = new Date(prev.endAt + 7 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  void endDate;
  return buildDefaultCycle({ year, month }, template);
}
