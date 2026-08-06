import type { PivotedHistoryRow } from './energyHistoryPivot';

export type EnergyHistoryStats = {
  total: number;
  avg: number;
  peak: number;
  /** e.g. `2026/07/30` or `2026/07/30 14:00-15:00` */
  peakLabel: string;
  count: number;
};

export function computeEnergyHistoryStats(
  rows: PivotedHistoryRow[],
): EnergyHistoryStats | null {
  if (rows.length === 0) return null;

  let total = 0;
  let peak = -Infinity;
  let peakLabel = '';

  for (const row of rows) {
    total += row.total;
    if (row.total > peak) {
      peak = row.total;
      peakLabel = row.time ? `${row.date} ${row.time}` : row.date;
    }
  }

  return {
    total,
    avg: total / rows.length,
    peak,
    peakLabel,
    count: rows.length,
  };
}

/** Per-device totals for ranking (desc). */
export function rankDeviceTotals(
  rows: PivotedHistoryRow[],
  deviceIds: string[],
): Array<{ deviceId: string; kWh: number }> {
  const sums = new Map<string, number>();
  for (const id of deviceIds) sums.set(id, 0);
  for (const row of rows) {
    for (const id of deviceIds) {
      sums.set(id, (sums.get(id) ?? 0) + (row.byDevice[id] ?? 0));
    }
  }
  return deviceIds
    .map((deviceId) => ({ deviceId, kWh: sums.get(deviceId) ?? 0 }))
    .sort((a, b) => b.kWh - a.kWh);
}

/** Per-device totals with share of grand total (0–100). */
export function deviceSharePercents(
  rows: PivotedHistoryRow[],
  deviceIds: string[],
): Array<{ deviceId: string; kWh: number; percent: number }> {
  const ranked = rankDeviceTotals(rows, deviceIds);
  const total = ranked.reduce((s, r) => s + r.kWh, 0);
  return ranked.map((r) => ({
    deviceId: r.deviceId,
    kWh: r.kWh,
    percent: total > 0 ? (r.kWh / total) * 100 : 0,
  }));
}
