import { bangkokMs } from './cycle';
import { bangkokYmd } from './prorateDaily';
import {
  filterHoursKwhRowsByRange,
  type HoursKwhRow,
} from './hoursKwhRows';

export type DeviceHourSeries = {
  deviceId: string;
  rows: HoursKwhRow[];
};

export type PivotedHistoryRow = {
  key: string;
  startMs: number;
  date: string;
  time?: string;
  byDevice: Record<string, number>;
  total: number;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function emptyByDevice(deviceIds: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of deviceIds) out[id] = 0;
  return out;
}

/** Outer-join hourly rows on startMs (half-open [startAt, endAt)). */
export function pivotHourlyHistory(
  series: DeviceHourSeries[],
  startAt: number,
  endAt: number,
  /** รายการที่นับในยอดรวม (ตัดตัวที่ซ้อนกันออก) */
  totalIds = series.map((s) => s.deviceId),
): PivotedHistoryRow[] {
  if (series.length === 0 || endAt <= startAt) return [];
  const deviceIds = series.map((s) => s.deviceId);
  const byMs = new Map<number, PivotedHistoryRow>();

  for (const { deviceId, rows } of series) {
    for (const row of filterHoursKwhRowsByRange(rows, startAt, endAt)) {
      let pivot = byMs.get(row.startMs);
      if (!pivot) {
        pivot = {
          key: `${row.startMs}`,
          startMs: row.startMs,
          date: row.date,
          time: row.time,
          byDevice: emptyByDevice(deviceIds),
          total: 0,
        };
        byMs.set(row.startMs, pivot);
      }
      pivot.byDevice[deviceId] = row.consumption;
    }
  }

  return Array.from(byMs.values())
    .sort((a, b) => a.startMs - b.startMs)
    .map((row) => ({
      ...row,
      total: totalIds.reduce((acc, id) => acc + (row.byDevice[id] ?? 0), 0),
    }));
}

/** Sum each device's hours by Bangkok day, then outer-join (inclusive day range). */
export function pivotDailyHistoryFromHourly(
  series: DeviceHourSeries[],
  rangeStartDayMs: number,
  rangeEndDayMs: number,
  totalIds = series.map((s) => s.deviceId),
): PivotedHistoryRow[] {
  if (series.length === 0 || rangeEndDayMs < rangeStartDayMs) return [];
  const deviceIds = series.map((s) => s.deviceId);
  const byDay = new Map<number, PivotedHistoryRow>();

  for (const { deviceId, rows } of series) {
    for (const row of rows) {
      const { y, m, d } = bangkokYmd(row.startMs);
      const dayStartMs = bangkokMs(y, m, d, 0, 0);
      if (dayStartMs < rangeStartDayMs || dayStartMs > rangeEndDayMs) continue;

      let pivot = byDay.get(dayStartMs);
      if (!pivot) {
        pivot = {
          key: `${dayStartMs}`,
          startMs: dayStartMs,
          date: `${y}/${pad2(m)}/${pad2(d)}`,
          byDevice: emptyByDevice(deviceIds),
          total: 0,
        };
        byDay.set(dayStartMs, pivot);
      }
      pivot.byDevice[deviceId] = (pivot.byDevice[deviceId] ?? 0) + row.consumption;
    }
  }

  return Array.from(byDay.values())
    .sort((a, b) => a.startMs - b.startMs)
    .map((row) => ({
      ...row,
      total: totalIds.reduce((acc, id) => acc + (row.byDevice[id] ?? 0), 0),
    }));
}
