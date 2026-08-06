import { bangkokMs } from './cycle';
import { d, roundKwh } from './money';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Bangkok Y-M-D parts for an instant */
export function bangkokYmd(ms: number): { y: number; m: number; d: number } {
  const shifted = new Date(ms + 7 * 60 * 60 * 1000);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
  };
}

function startOfBangkokDay(y: number, m: number, d: number): number {
  return bangkokMs(y, m, d, 0, 0);
}

/**
 * Sum daily kWh over half-open [startAt, endAt) with hour proration on edge days (Grill Q1).
 * `dailyKwh[0]` = usage for "today" relative to `asOfMs` (default now), then backwards.
 */
export function sumProratedDailyKwh(
  dailyKwh: number[],
  startAt: number,
  endAt: number,
  asOfMs = Date.now(),
): number {
  if (endAt <= startAt || dailyKwh.length === 0) return 0;

  const today = bangkokYmd(asOfMs);
  const todayStart = startOfBangkokDay(today.y, today.m, today.d);

  let total = d(0);
  for (let i = 0; i < dailyKwh.length; i += 1) {
    const dayStart = todayStart - i * DAY_MS;
    const dayEnd = dayStart + DAY_MS;
    const overlapStart = Math.max(startAt, dayStart);
    const overlapEnd = Math.min(endAt, dayEnd);
    if (overlapEnd <= overlapStart) continue;
    const fraction = d(overlapEnd - overlapStart).div(DAY_MS);
    total = total.plus(d(dailyKwh[i]!).times(fraction));
  }
  return roundKwh(total);
}
