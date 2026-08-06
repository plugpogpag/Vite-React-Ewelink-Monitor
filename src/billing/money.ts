import Decimal from 'decimal.js';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export { Decimal };

export type DecimalValue = Decimal.Value;

/** VAT rate for MEA non-TOU bills */
export const VAT_RATE = '0.07';

export function d(value: DecimalValue): Decimal {
  return new Decimal(value);
}

/** Round money to 2 decimal places (baht) — single source for billing amounts */
export function roundBaht(value: DecimalValue): number {
  return d(value).toDecimalPlaces(2).toNumber();
}

/** Round energy to 2 decimal places (kWh) */
export function roundKwh(value: DecimalValue): number {
  return d(value).toDecimalPlaces(2).toNumber();
}

/** Satang/kWh string or number → baht/kWh (2 dp) */
export function satangToBaht(satang: string | number): number {
  const raw = typeof satang === 'number' ? d(satang) : d(String(satang).trim());
  if (!raw.isFinite()) {
    throw new Error(`ค่า Ft ไม่ใช่ตัวเลข: ${satang}`);
  }
  return raw.div(100).toDecimalPlaces(2).toNumber();
}

export function sumBaht(values: readonly number[]): number {
  return roundBaht(values.reduce((sum, n) => d(sum).plus(n), d(0)));
}

export function sumKwh(values: readonly number[]): number {
  return roundKwh(values.reduce((sum, n) => d(sum).plus(n), d(0)));
}
