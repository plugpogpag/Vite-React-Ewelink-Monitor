import { d, roundKwh } from './money';

/**
 * Decode CoolKit hundredDaysKwhData hex string into daily kWh.
 * Day 0 = today (device/server "current day"), then backwards.
 * Each day = 6 hex chars → 3 bytes: kWh = b0 + b1/10 + b2/100
 * @see CoolKit UIIDProtocol hundredDaysKwhData
 */
export function parseHundredDaysKwhData(hex: string): number[] {
  const cleaned = hex.trim().toLowerCase().replace(/[^0-9a-f]/g, '');
  if (cleaned.length < 6) return [];
  const days: number[] = [];
  const usable = cleaned.slice(0, Math.floor(cleaned.length / 6) * 6);
  for (let i = 0; i + 6 <= usable.length && days.length < 100; i += 6) {
    const b0 = Number.parseInt(usable.slice(i, i + 2), 16);
    const b1 = Number.parseInt(usable.slice(i + 2, i + 4), 16);
    const b2 = Number.parseInt(usable.slice(i + 4, i + 6), 16);
    if (Number.isNaN(b0) || Number.isNaN(b1) || Number.isNaN(b2)) {
      days.push(0);
      continue;
    }
    days.push(roundKwh(d(b0).plus(d(b1).div(10)).plus(d(b2).div(100))));
  }
  return days;
}
