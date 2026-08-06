import { d, roundKwh } from './money';

/**
 * Decode POWCT / POWR3 `hoursKwhData` into hourly kWh.
 * Index 0 = current hour, then backwards.
 *
 * POWCT (uiid 190) cloud payload uses **4 chars/hour** (744h ≈ 31 days):
 *   `0002` → 0.02 kWh, `0117` → 1.17 kWh
 *
 * Some POWR3 paths use **3 chars/hour** — chosen by length heuristics.
 */
export function parseHoursKwhData(hex: string): number[] {
  const cleaned = hex.trim().toLowerCase().replace(/[^0-9a-f]/g, '');
  if (cleaned.length < 3) return [];

  const width = chooseChunkWidth(cleaned.length);
  if (width === 4) return parseFourCharHours(cleaned);
  return parseThreeCharHours(cleaned.slice(0, Math.floor(cleaned.length / 3) * 3));
}

function chooseChunkWidth(length: number): 3 | 4 {
  // POWCT cloud payloads are always 4 chars/hour. Prefer 4 whenever the
  // length aligns — lengths like 60/72 are also divisible by 3 and used to
  // be mis-read as 3-char (e.g. `0005` → `050`/`500` → 0.50/5.00).
  if (length % 4 === 0) return 4;
  if (length % 3 === 0) return 3;
  return 3;
}

function parseFourCharHours(cleaned: string): number[] {
  const hours: number[] = [];
  for (let i = 0; i + 4 <= cleaned.length; i += 4) {
    const whole = Number.parseInt(cleaned.slice(i, i + 2), 16);
    const frac = Number.parseInt(cleaned.slice(i + 2, i + 4), 10);
    if (Number.isNaN(whole) || Number.isNaN(frac)) {
      hours.push(0);
      continue;
    }
    hours.push(roundKwh(d(whole).plus(d(frac).div(100))));
  }
  return hours;
}

function parseThreeCharHours(cleaned: string): number[] {
  const hours: number[] = [];
  for (let i = 0; i + 3 <= cleaned.length; i += 3) {
    const whole = Number.parseInt(cleaned[i]!, 16);
    const frac = Number.parseInt(cleaned.slice(i + 1, i + 3), 10);
    if (Number.isNaN(whole) || Number.isNaN(frac)) {
      hours.push(0);
      continue;
    }
    hours.push(roundKwh(d(whole).plus(d(frac).div(100))));
  }
  return hours;
}
