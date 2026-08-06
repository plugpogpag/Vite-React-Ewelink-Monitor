import { buildHoursKwhRows } from './hoursKwhRows';
import { bangkokMs } from './cycle';
import { bangkokYmd } from './prorateDaily';

const DAY_MS = 24 * 60 * 60 * 1000;

export type DailyKwhRow = {
  key: string;
  /** Start of calendar day Asia/Bangkok (ms). */
  dayStartMs: number;
  /** `YYYY/MM/DD` (Gregorian, eWeLink-style) */
  date: string;
  consumption: number;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function startOfBangkokDayMs(asOfMs: number): number {
  const { y, m, d } = bangkokYmd(asOfMs);
  return bangkokMs(y, m, d, 0, 0);
}

/**
 * Map newest-first daily kWh (API order, index 0 = today) to table rows oldest → newest.
 */
export function buildDailyKwhRows(
  dailyKwh: number[],
  asOfMs = Date.now(),
): DailyKwhRow[] {
  if (dailyKwh.length === 0) return [];

  const day0 = startOfBangkokDayMs(asOfMs);
  const newestFirst: DailyKwhRow[] = [];

  for (let i = 0; i < dailyKwh.length; i += 1) {
    const dayStartMs = day0 - i * DAY_MS;
    const { y, m, d } = bangkokYmd(dayStartMs);
    newestFirst.push({
      key: `${dayStartMs}`,
      dayStartMs,
      date: `${y}/${pad2(m)}/${pad2(d)}`,
      consumption: dailyKwh[i]!,
    });
  }

  return newestFirst.reverse();
}

/** Sum hourly samples into calendar-day rows (oldest → newest). */
export function buildDailyKwhRowsFromHourly(
  hourlyKwh: number[],
  asOfMs = Date.now(),
): DailyKwhRow[] {
  const hourRows = buildHoursKwhRows(hourlyKwh, asOfMs);
  const byDay = new Map<number, { date: string; consumption: number }>();

  for (const row of hourRows) {
    const { y, m, d } = bangkokYmd(row.startMs);
    const dayStartMs = bangkokMs(y, m, d, 0, 0);
    const date = `${y}/${pad2(m)}/${pad2(d)}`;
    const prev = byDay.get(dayStartMs);
    byDay.set(dayStartMs, {
      date,
      consumption: (prev?.consumption ?? 0) + row.consumption,
    });
  }

  return Array.from(byDay.entries())
    .sort(([a], [b]) => a - b)
    .map(([dayStartMs, { date, consumption }]) => ({
      key: `${dayStartMs}`,
      dayStartMs,
      date,
      consumption,
    }));
}

/**
 * Keep days whose dayStartMs is in inclusive [rangeStartDayMs, rangeEndDayMs]
 * (both ends = start-of-day Bangkok ms).
 */
export function filterDailyKwhRowsByDateRange(
  rows: DailyKwhRow[],
  rangeStartDayMs: number,
  rangeEndDayMs: number,
): DailyKwhRow[] {
  if (rangeEndDayMs < rangeStartDayMs) return [];
  return rows.filter(
    (r) => r.dayStartMs >= rangeStartDayMs && r.dayStartMs <= rangeEndDayMs,
  );
}
