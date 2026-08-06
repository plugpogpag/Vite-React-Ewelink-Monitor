import { bangkokDayjs } from '@/utils/dateFormat';

const HOUR_MS = 60 * 60 * 1000;

export type HoursKwhRow = {
  key: string;
  /** Hour start instant (Asia/Bangkok wall mapped via bangkokDayjs). */
  startMs: number;
  /** `YYYY/MM/DD` (Gregorian, matches eWeLink export style) */
  date: string;
  /** `HH:00-HH:00` */
  time: string;
  consumption: number;
};

function startOfHourMs(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Map newest-first hourly kWh (API order) to table rows like eWeLink:
 * `| date | time | consumption(KWh) |` oldest → newest.
 */
export function buildHoursKwhRows(
  hourlyKwh: number[],
  asOfMs = Date.now(),
): HoursKwhRow[] {
  if (hourlyKwh.length === 0) return [];

  const hour0 = startOfHourMs(asOfMs);
  const newestFirst: HoursKwhRow[] = [];

  for (let i = 0; i < hourlyKwh.length; i += 1) {
    const startMs = hour0 - i * HOUR_MS;
    const endMs = startMs + HOUR_MS;
    const start = bangkokDayjs(startMs);
    const end = bangkokDayjs(endMs);
    newestFirst.push({
      key: `${startMs}`,
      startMs,
      date: `${start.year()}/${pad2(start.month() + 1)}/${pad2(start.date())}`,
      time: `${pad2(start.hour())}:00-${pad2(end.hour())}:00`,
      consumption: hourlyKwh[i]!,
    });
  }

  return newestFirst.reverse();
}

export function toHoursKwhRow(startMs: number, consumption: number): HoursKwhRow {
  const endMs = startMs + HOUR_MS;
  const start = bangkokDayjs(startMs);
  const end = bangkokDayjs(endMs);
  return {
    key: `${startMs}`,
    startMs,
    date: `${start.year()}/${pad2(start.month() + 1)}/${pad2(start.date())}`,
    time: `${pad2(start.hour())}:00-${pad2(end.hour())}:00`,
    consumption,
  };
}

/** Keep hours whose start is in half-open [startAt, endAt). */
export function filterHoursKwhRowsByRange(
  rows: HoursKwhRow[],
  startAt: number,
  endAt: number,
): HoursKwhRow[] {
  if (endAt <= startAt) return [];
  return rows.filter((r) => r.startMs >= startAt && r.startMs < endAt);
}

export function sumHoursKwhRows(rows: HoursKwhRow[]): number {
  return rows.reduce((acc, r) => acc + r.consumption, 0);
}

/** How many hours back from `asOfMs` to cover `startAt` (inclusive of that hour). */
export function hoursBackNeeded(startAt: number, asOfMs = Date.now()): number {
  const hour0 = startOfHourMs(asOfMs);
  const startHour = startOfHourMs(startAt);
  if (startHour > hour0) return 1;
  return Math.floor((hour0 - startHour) / HOUR_MS) + 1;
}

/** CoolKit getHoursKwh end index (inclusive), capped at device max (~31d). */
export function getHoursKwhEndIndex(startAt: number, asOfMs = Date.now(), maxEnd = 743): number {
  const needed = hoursBackNeeded(startAt, asOfMs);
  return Math.min(maxEnd, Math.max(0, needed - 1));
}

/** Calendar days covered by the 744h buffer (inclusive of today). */
export const HOURS_KWH_HISTORY_DAYS = 31;

/** Selectable calendar-day bounds for history UI (Asia/Bangkok). */
export function hoursKwhHistoryDayBounds(asOfMs = Date.now()) {
  const maxDay = bangkokDayjs(asOfMs).startOf('day');
  const minDay = maxDay.subtract(HOURS_KWH_HISTORY_DAYS - 1, 'day');
  return { minDay, maxDay };
}
