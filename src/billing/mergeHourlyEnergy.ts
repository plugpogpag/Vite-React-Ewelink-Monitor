import { d, roundKwh } from './money';
import type { ExportHourPoint } from './parseEwelinkExport';
import { buildHoursKwhRows, toHoursKwhRow, type HoursKwhRow } from './hoursKwhRows';
import { hourlyBufferStartMs } from './combineEnergy';

const HOUR_MS = 60 * 60 * 1000;

export type MergedEnergySource = 'hours' | 'import' | 'hours+import';

export type MergedHourlyEnergy = {
  kWh: number;
  source: MergedEnergySource;
  incomplete: boolean;
  coveredFromMs: number;
  apiSamples: number;
  importSamples: number;
};

function startOfHourMs(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

function hourMapFromApi(hourlyKwh: number[], asOfMs: number): Map<number, number> {
  const rows = buildHoursKwhRows(hourlyKwh, asOfMs);
  return new Map(rows.map((r) => [r.startMs, r.consumption]));
}

function hourMapFromImport(points: ExportHourPoint[], anchorDayMs: number): Map<number, number> {
  const map = new Map<number, number>();
  for (const p of points) {
    if (p.startMs < anchorDayMs) continue;
    const hourStart = startOfHourMs(p.startMs);
    map.set(hourStart, p.kwh);
  }
  return map;
}

/** Per-hour kWh map — API preferred inside buffer, import fills older gaps. */
export function buildMergedHourMap(options: {
  hourlyKwh?: number[];
  importPoints?: ExportHourPoint[];
  asOfMs?: number;
  anchorDayMs?: number;
}): Map<number, number> {
  const { hourlyKwh = [], importPoints = [] } = options;
  const asOfMs = options.asOfMs ?? Date.now();
  const anchorDayMs = options.anchorDayMs ?? 0;

  const apiMap = hourMapFromApi(hourlyKwh, asOfMs);
  const importMap = hourMapFromImport(importPoints, anchorDayMs);
  const bufferStart = hourlyBufferStartMs(hourlyKwh.length, asOfMs);

  const merged = new Map<number, number>();
  for (const [t, v] of importMap) merged.set(t, v);
  for (const [t, v] of apiMap) {
    if (bufferStart == null || t >= bufferStart) merged.set(t, v);
  }
  return merged;
}

/** Oldest → newest rows. Live hours win inside the device buffer; import fills the rest. */
export function mergedHistoryRows(options: {
  hourlyKwh?: number[];
  importPoints?: ExportHourPoint[];
  asOfMs?: number;
  anchorDayMs?: number;
}): HoursKwhRow[] {
  return Array.from(buildMergedHourMap(options).entries())
    .sort((a, b) => a[0] - b[0])
    .map(([startMs, kwh]) => toHoursKwhRow(startMs, kwh));
}

/**
 * Sum kWh over half-open [startAt, endAt) using API hours first, then import fill.
 */
export function mergeHourlyAndImportKwh(options: {
  startAt: number;
  endAt: number;
  asOfMs?: number;
  hourlyKwh?: number[];
  importPoints?: ExportHourPoint[];
  anchorDayMs?: number;
}): MergedHourlyEnergy {
  const { startAt, endAt, hourlyKwh = [], importPoints = [] } = options;
  const asOfMs = options.asOfMs ?? Date.now();
  const anchorDayMs = options.anchorDayMs ?? 0;

  if (endAt <= startAt) {
    return {
      kWh: 0,
      source: 'hours',
      incomplete: true,
      coveredFromMs: startAt,
      apiSamples: 0,
      importSamples: 0,
    };
  }

  const apiMap = hourMapFromApi(hourlyKwh, asOfMs);
  const importMap = hourMapFromImport(importPoints, anchorDayMs);
  const bufferStart = hourlyBufferStartMs(hourlyKwh.length, asOfMs);
  const merged = buildMergedHourMap({ hourlyKwh, importPoints, asOfMs, anchorDayMs });

  let total = d(0);
  let usedApi = false;
  let usedImport = false;
  let firstCovered: number | null = null;
  let missing = false;

  for (let t = startOfHourMs(startAt); t < endAt; t += HOUR_MS) {
    const hourEnd = t + HOUR_MS;
    const overlapStart = Math.max(startAt, t);
    const overlapEnd = Math.min(endAt, hourEnd);
    if (overlapEnd <= overlapStart) continue;

    const fraction = d(overlapEnd - overlapStart).div(HOUR_MS);
    const kwh = merged.get(t);

    if (kwh == null) {
      missing = true;
      continue;
    }

    if (apiMap.has(t) && (bufferStart == null || t >= bufferStart)) usedApi = true;
    else if (importMap.has(t)) usedImport = true;

    if (firstCovered == null) firstCovered = overlapStart;
    total = total.plus(d(kwh).times(fraction));
  }

  const source: MergedEnergySource =
    usedApi && usedImport ? 'hours+import' : usedImport ? 'import' : 'hours';

  return {
    kWh: roundKwh(total),
    source,
    incomplete: missing,
    coveredFromMs: firstCovered ?? startAt,
    apiSamples: apiMap.size,
    importSamples: importMap.size,
  };
}
