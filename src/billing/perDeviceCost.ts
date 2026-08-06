import type { BillBreakdown } from './calculator';
import { d, roundBaht } from './money';

export type PerDeviceCostRow = {
  deviceId: string;
  kWh: number;
  amountBaht: number;
};

/**
 * Split bill grand total across devices by kWh share.
 * Last device absorbs rounding remainder so rows sum to grandTotal.
 */
export function allocatePerDeviceCosts(
  perDevice: ReadonlyArray<{ deviceId: string; kWh: number }>,
  breakdown: Pick<BillBreakdown, 'kWh' | 'grandTotal'>,
): PerDeviceCostRow[] {
  if (perDevice.length === 0) return [];

  const totalKWh = d(breakdown.kWh);
  if (totalKWh.lte(0)) {
    return perDevice.map((row) => ({ deviceId: row.deviceId, kWh: row.kWh, amountBaht: 0 }));
  }

  const grandTotal = d(breakdown.grandTotal);
  const sorted = [...perDevice].sort((a, b) => a.deviceId.localeCompare(b.deviceId));

  let allocated = d(0);
  const byId = new Map<string, PerDeviceCostRow>();

  sorted.forEach((row, index) => {
    const isLast = index === sorted.length - 1;
    const amountBaht = isLast
      ? roundBaht(grandTotal.minus(allocated))
      : roundBaht(d(row.kWh).div(totalKWh).times(grandTotal));
    if (!isLast) allocated = allocated.plus(amountBaht);
    byId.set(row.deviceId, { deviceId: row.deviceId, kWh: row.kWh, amountBaht });
  });

  return perDevice.map((row) => byId.get(row.deviceId)!);
}

export function mergePerDeviceCosts<T extends { deviceId: string; kWh: number }>(
  perDevice: T[],
  breakdown: Pick<BillBreakdown, 'kWh' | 'grandTotal'>,
): Array<T & { amountBaht: number }> {
  const costs = allocatePerDeviceCosts(perDevice, breakdown);
  const amountById = new Map(costs.map((row) => [row.deviceId, row.amountBaht]));
  return perDevice.map((row) => ({
    ...row,
    amountBaht: amountById.get(row.deviceId) ?? 0,
  }));
}
