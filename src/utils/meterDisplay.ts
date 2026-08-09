import { formatNumber } from '@/billing/moneyFormat';
import { tokens } from '@/theme/theme';

/** Cloud raw units for these keys are centi-units (e.g. POWCT: 3516 → 35.16 W). */
const SCALE_100_KEYS = new Set([
  'power',
  'voltage',
  'current',
  'dayKwh',
  'monthKwh',
  'yesterdayKwh',
]);

const HIDDEN_PARAM_KEYS = new Set([
  'getHoursKwh',
  'hoursKwhData',
  'hundredDaysKwhData',
  'oneKwhData',
  'getHoursKwhData',
  'd_seq',
]);

export const METER_DISPLAY_ORDER = [
  'power',
  'voltage',
  'current',
  'dayKwh',
  'yesterdayKwh',
  'monthKwh',
  'rssi',
  'temperature',
  'humidity',
  'fwVersion',
] as const;

const LABELS: Record<string, string> = {
  power: 'กำลังไฟ',
  voltage: 'แรงดัน',
  current: 'กระแส',
  dayKwh: 'วันนี้',
  monthKwh: 'เดือนนี้',
  yesterdayKwh: 'เมื่อวาน',
  temperature: 'อุณหภูมิ',
  humidity: 'ความชื้น',
  rssi: 'สัญญาณ Wi-Fi',
  fwVersion: 'เฟิร์มแวร์',
};

const UNITS: Record<string, string> = {
  power: 'W',
  voltage: 'V',
  current: 'A',
  dayKwh: 'kWh',
  monthKwh: 'kWh',
  yesterdayKwh: 'kWh',
  temperature: '°C',
  humidity: '%',
  rssi: 'dBm',
};

export type MeterDisplayRow = {
  key: string;
  label: string;
  text: string;
  /** Optional color for the value (e.g. RSSI). */
  color?: string;
};

function shouldHideKey(key: string): boolean {
  if (HIDDEN_PARAM_KEYS.has(key)) return true;
  if (/Data$/i.test(key)) return true;
  if (/^get[A-Z]/.test(key)) return true;
  return false;
}

/** Energy total keys: exact set or suffix `Kwh` / `kwh` (not `kwhMode`). */
export function isEnergyKwhKey(key: string): boolean {
  if (SCALE_100_KEYS.has(key) && key.toLowerCase().includes('kwh')) return true;
  return /Kwh$/i.test(key) && !/^get/i.test(key) && !/data/i.test(key);
}

function shouldScaleBy100(key: string): boolean {
  if (SCALE_100_KEYS.has(key)) return true;
  return isEnergyKwhKey(key);
}

/**
 * Scale POWCT centi-units. Skip non-integers so already-scaled floats
 * (e.g. 35.16) are not divided again.
 */
export function scaleMeterNumber(key: string, value: number): number {
  if (!Number.isFinite(value)) return value;
  if (!shouldScaleBy100(key)) return value;
  if (!Number.isInteger(value)) return value;
  return value / 100;
}

export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function meterParamLabel(key: string): string {
  return LABELS[key] ?? key;
}

export function meterParamUnit(key: string): string | undefined {
  if (UNITS[key]) return UNITS[key];
  if (isEnergyKwhKey(key)) return 'kWh';
  return undefined;
}

/** Wi-Fi RSSI: strong / ok / weak. */
export function rssiColor(rssi: number): string {
  if (rssi >= -50) return tokens.brand.success;
  if (rssi >= -70) return tokens.brand.accent;
  return tokens.brand.emphasis;
}

export function formatMeterParamText(key: string, value: unknown): string | null {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'เปิด' : 'ปิด';
  if (typeof value === 'object') return null; // hide blobs like { start, end }

  const numeric = toFiniteNumber(value);
  if (numeric !== null && (typeof value === 'number' || shouldScaleBy100(key) || key === 'rssi')) {
    // Numeric string on scaled keys / rssi → scale + format; plain non-scaled strings keep below.
    const scaled = scaleMeterNumber(key, numeric);
    const num = key === 'rssi' ? String(Math.round(scaled)) : formatNumber(scaled);
    const unit = meterParamUnit(key);
    return unit ? `${num} ${unit}` : num;
  }

  if (typeof value === 'string') {
    const unit = meterParamUnit(key);
    return unit ? `${value} ${unit}` : value;
  }

  if (numeric !== null) {
    const scaled = scaleMeterNumber(key, numeric);
    const num = formatNumber(scaled);
    const unit = meterParamUnit(key);
    return unit ? `${num} ${unit}` : num;
  }

  return String(value);
}

export function buildMeterDisplayRows(
  params: Record<string, unknown>,
): MeterDisplayRow[] {
  const keys = Object.keys(params).filter((key) => {
    if (shouldHideKey(key)) return false;
    if (LABELS[key]) return true;
    if (isEnergyKwhKey(key) && typeof params[key] !== 'object') return true;
    return false;
  });

  keys.sort((a, b) => {
    const ia = METER_DISPLAY_ORDER.indexOf(a as (typeof METER_DISPLAY_ORDER)[number]);
    const ib = METER_DISPLAY_ORDER.indexOf(b as (typeof METER_DISPLAY_ORDER)[number]);
    const ra = ia === -1 ? 1000 : ia;
    const rb = ib === -1 ? 1000 : ib;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });

  const rows: MeterDisplayRow[] = [];
  for (const key of keys) {
    const text = formatMeterParamText(key, params[key]);
    if (text === null) continue;
    const row: MeterDisplayRow = {
      key,
      label: meterParamLabel(key),
      text,
    };
    const rssi = key === 'rssi' ? toFiniteNumber(params[key]) : null;
    if (rssi !== null) {
      row.color = rssiColor(rssi);
    }
    rows.push(row);
  }
  return rows;
}
