import { d, roundKwh } from './money';
import { sumProratedDailyKwh } from './prorateDaily';
import { sumProratedHourlyKwh } from './prorateHourly';

const HOUR_MS = 60 * 60 * 1000;

export type EnergySource = 'hours' | 'days' | 'hours+days';

export type CombinedEnergyResult = {
  kWh: number;
  source: EnergySource;
  /** True when part of [startAt, endAt) has no hourly or daily samples. */
  incomplete: boolean;
  /** First instant inside the cycle that we could cover (may be > startAt). */
  coveredFromMs: number;
  hourlySamples: number;
  dailySamples: number;
};

function startOfHourMs(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

/** Oldest hour-start covered by newest-first hourly buffer. */
export function hourlyBufferStartMs(sampleCount: number, asOfMs = Date.now()): number | null {
  if (sampleCount <= 0) return null;
  return startOfHourMs(asOfMs) - (sampleCount - 1) * HOUR_MS;
}

/**
 * Prefer precise hourly kWh; if the hour buffer starts after `startAt`,
 * fill the gap with daily history so long cycles are not silently truncated.
 */
export function combineHourlyAndDailyKwh(options: {
  startAt: number;
  endAt: number;
  asOfMs?: number;
  hourlyKwh?: number[];
  dailyKwh?: number[];
}): CombinedEnergyResult {
  const { startAt, endAt, hourlyKwh = [], dailyKwh = [] } = options;
  const asOfMs = options.asOfMs ?? Date.now();

  if (endAt <= startAt) {
    return {
      kWh: 0,
      source: 'hours',
      incomplete: true,
      coveredFromMs: startAt,
      hourlySamples: 0,
      dailySamples: 0,
    };
  }

  const bufferStart = hourlyBufferStartMs(hourlyKwh.length, asOfMs);
  const hasHours = bufferStart != null;
  const hasDays = dailyKwh.length > 0;

  if (hasHours && bufferStart! <= startAt) {
    return {
      kWh: sumProratedHourlyKwh(hourlyKwh, startAt, endAt, asOfMs),
      source: 'hours',
      incomplete: false,
      coveredFromMs: startAt,
      hourlySamples: hourlyKwh.length,
      dailySamples: 0,
    };
  }

  if (hasHours && hasDays) {
    const gapEnd = Math.min(endAt, bufferStart!);
    const daysPart =
      gapEnd > startAt ? sumProratedDailyKwh(dailyKwh, startAt, gapEnd, asOfMs) : 0;
    const hoursPart = sumProratedHourlyKwh(hourlyKwh, Math.max(startAt, bufferStart!), endAt, asOfMs);
    // Daily series may itself not reach startAt — treat as incomplete if day0 window is short.
    const day0Start = (() => {
      const shifted = new Date(asOfMs + 7 * 60 * 60 * 1000);
      const y = shifted.getUTCFullYear();
      const m = shifted.getUTCMonth() + 1;
      const day = shifted.getUTCDate();
      const pad = (n: number) => String(n).padStart(2, '0');
      return Date.parse(`${y}-${pad(m)}-${pad(day)}T00:00:00+07:00`);
    })();
    const dailyOldest = day0Start - (dailyKwh.length - 1) * 24 * HOUR_MS;
    const incomplete = dailyOldest > startAt;

    return {
      kWh: roundKwh(d(daysPart).plus(hoursPart)),
      source: 'hours+days',
      incomplete,
      coveredFromMs: Math.max(startAt, Math.min(dailyOldest, bufferStart!)),
      hourlySamples: hourlyKwh.length,
      dailySamples: dailyKwh.length,
    };
  }

  if (hasHours) {
    return {
      kWh: sumProratedHourlyKwh(hourlyKwh, startAt, endAt, asOfMs),
      source: 'hours',
      incomplete: true,
      coveredFromMs: Math.max(startAt, bufferStart!),
      hourlySamples: hourlyKwh.length,
      dailySamples: 0,
    };
  }

  if (hasDays) {
    const day0Start = (() => {
      const shifted = new Date(asOfMs + 7 * 60 * 60 * 1000);
      const y = shifted.getUTCFullYear();
      const m = shifted.getUTCMonth() + 1;
      const day = shifted.getUTCDate();
      const pad = (n: number) => String(n).padStart(2, '0');
      return Date.parse(`${y}-${pad(m)}-${pad(day)}T00:00:00+07:00`);
    })();
    const dailyOldest = day0Start - (dailyKwh.length - 1) * 24 * HOUR_MS;
    return {
      kWh: sumProratedDailyKwh(dailyKwh, startAt, endAt, asOfMs),
      source: 'days',
      incomplete: dailyOldest > startAt,
      coveredFromMs: Math.max(startAt, dailyOldest),
      hourlySamples: 0,
      dailySamples: dailyKwh.length,
    };
  }

  return {
    kWh: 0,
    source: 'hours',
    incomplete: true,
    coveredFromMs: startAt,
    hourlySamples: 0,
    dailySamples: 0,
  };
}
