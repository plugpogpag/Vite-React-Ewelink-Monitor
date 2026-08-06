import type { BillingCycle } from './types';
import { formatMonthKeyBE } from '@/utils/dateFormat';

/** Bangkok calendar `YYYY-MM` for an instant. */
export function ftMonthKeyFromMs(ms: number): string {
  const shifted = new Date(ms + 7 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Ft month used when closing a billing cycle.
 * Rule: calendar month of `endAt` (Asia/Bangkok) — วันจดมิเตอร์ / เดือนที่ออกใบประมาณการ
 * (รอบ 19 ม.ค.→19 ก.พ. ใช้ Ft เดือนก.พ.)
 */
export function ftMonthKeyForCycle(cycle: Pick<BillingCycle, 'endAt'>): string {
  return ftMonthKeyFromMs(cycle.endAt);
}

export function describeFtMonthForCycle(cycle: Pick<BillingCycle, 'startAt' | 'endAt'>): string {
  const key = ftMonthKeyForCycle(cycle);
  return `ใช้ Ft เดือน ${formatMonthKeyBE(key)} (ตามวันสิ้นรอบ / จดมิเตอร์)`;
}
