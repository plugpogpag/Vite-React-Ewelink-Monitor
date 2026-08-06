/**
 * Lightweight display formatters for billing UI (no decimal.js).
 * Use for values already rounded at calculation time (`roundBaht`, `roundKwh`, `satangToBaht`).
 */

export const DECIMAL_PLACES = 2;

function formatDecimal(value: number, fractionDigits = DECIMAL_PLACES): string {
  const factor = 10 ** fractionDigits;
  return (Math.round(value * factor + Number.EPSILON) / factor).toFixed(fractionDigits);
}

export function formatBaht(value: number): string {
  return formatDecimal(value);
}

export function formatKwh(value: number): string {
  return formatDecimal(value);
}

export function formatFtRate(value: number): string {
  return formatDecimal(value);
}

/** Format any numeric reading (power, voltage, meter params, etc.) */
export function formatNumber(value: number): string {
  return formatDecimal(value);
}
