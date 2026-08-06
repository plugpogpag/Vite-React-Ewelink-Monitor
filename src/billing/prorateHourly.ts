import { d, roundKwh } from './money';

const HOUR_MS = 60 * 60 * 1000;

function startOfHour(ms: number): number {
  return Math.floor(ms / HOUR_MS) * HOUR_MS;
}

/**
 * Sum hourly kWh over half-open [startAt, endAt).
 * `hourlyKwh[0]` = usage for the hour containing `asOfMs`, then backwards.
 */
export function sumProratedHourlyKwh(
  hourlyKwh: number[],
  startAt: number,
  endAt: number,
  asOfMs = Date.now(),
): number {
  if (endAt <= startAt || hourlyKwh.length === 0) return 0;

  const hour0Start = startOfHour(asOfMs);
  let total = d(0);

  for (let i = 0; i < hourlyKwh.length; i += 1) {
    const hourStart = hour0Start - i * HOUR_MS;
    const hourEnd = hourStart + HOUR_MS;
    const overlapStart = Math.max(startAt, hourStart);
    const overlapEnd = Math.min(endAt, hourEnd);
    if (overlapEnd <= overlapStart) continue;
    const fraction = d(overlapEnd - overlapStart).div(HOUR_MS);
    total = total.plus(d(hourlyKwh[i]!).times(fraction));
  }

  return roundKwh(total);
}
