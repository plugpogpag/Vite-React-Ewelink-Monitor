import { bangkokMs } from './cycle';
import { bangkokYmd } from './prorateDaily';
import type { DeviceHourSeries } from './energyHistoryPivot';

const DAY_MS = 24 * 60 * 60 * 1000;

export type DayHourHeatmap = {
  /** `YYYY/MM/DD` oldest → newest */
  dayLabels: string[];
  dayStartMs: number[];
  /** values[dayIndex][hour 0–23] */
  values: number[][];
  max: number;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function bangkokHour(startMs: number): number {
  return new Date(startMs + 7 * 60 * 60 * 1000).getUTCHours();
}

function dayLabel(dayStartMs: number): string {
  const { y, m, d } = bangkokYmd(dayStartMs);
  return `${y}/${pad2(m)}/${pad2(d)}`;
}

/**
 * Build day × hour (0–23) matrix for heatmap.
 * `source`: `'total'` sums all devices, else a single deviceId.
 */
export function buildDayHourHeatmap(
  series: DeviceHourSeries[],
  rangeStartDayMs: number,
  rangeEndDayMs: number,
  source: 'total' | string,
): DayHourHeatmap {
  if (series.length === 0 || rangeEndDayMs < rangeStartDayMs) {
    return { dayLabels: [], dayStartMs: [], values: [], max: 0 };
  }

  const dayStartMs: number[] = [];
  for (let t = rangeStartDayMs; t <= rangeEndDayMs; t += DAY_MS) {
    dayStartMs.push(t);
  }

  const dayIndex = new Map(dayStartMs.map((ms, i) => [ms, i]));
  const values = dayStartMs.map(() => Array.from({ length: 24 }, () => 0));

  for (const { deviceId, rows } of series) {
    if (source !== 'total' && deviceId !== source) continue;
    for (const row of rows) {
      const { y, m, d } = bangkokYmd(row.startMs);
      const dayMs = bangkokMs(y, m, d, 0, 0);
      const di = dayIndex.get(dayMs);
      if (di == null) continue;
      const hour = bangkokHour(row.startMs);
      values[di]![hour]! += row.consumption;
    }
  }

  let max = 0;
  for (const row of values) {
    for (const v of row) {
      if (v > max) max = v;
    }
  }

  return {
    dayLabels: dayStartMs.map(dayLabel),
    dayStartMs,
    values,
    max,
  };
}

/** Interpolate MegaMan-ish scale: pale → cyan → gold → red. */
export function heatmapCellColor(value: number, max: number): string {
  if (max <= 0 || value <= 0) return '#EEF2F8';
  const t = Math.min(1, value / max);
  if (t < 0.33) {
    const u = t / 0.33;
    return lerpHex('#EEF2F8', '#4FC3F7', u);
  }
  if (t < 0.66) {
    const u = (t - 0.33) / 0.33;
    return lerpHex('#4FC3F7', '#FFC107', u);
  }
  const u = (t - 0.66) / 0.34;
  return lerpHex('#FFC107', '#E53935', u);
}

function lerpHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl = Math.round(ca.b + (cb.b - ca.b) * t);
  return `rgb(${r},${g},${bl})`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  return {
    r: Number.parseInt(h.slice(0, 2), 16),
    g: Number.parseInt(h.slice(2, 4), 16),
    b: Number.parseInt(h.slice(4, 6), 16),
  };
}
