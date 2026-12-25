import { formatFtRate } from '@/billing/moneyFormat';
import type { FtTable } from '@/billing/ft';
import { resolveFtMonthKeyForCycle } from '@/billing/runBilling';
import type { BillingCycle, BillingProfile } from '@/billing/types';
import { formatMonthKeyBE } from '@/utils/dateFormat';

export function billingFtMonthKey(
  profile: BillingProfile,
  cycle: BillingCycle | null,
): string {
  if (!cycle) return profile.ftMonthKey;
  return resolveFtMonthKeyForCycle(cycle, profile);
}

export function computeFtLabel(
  profile: BillingProfile,
  cycle: BillingCycle | null,
  ftTable: FtTable,
): string {
  if (profile.ftManualBahtPerKwh != null) {
    return `${formatFtRate(profile.ftManualBahtPerKwh)} บาท/หน่วย (มือ)`;
  }
  const monthKey = billingFtMonthKey(profile, cycle);
  const rate = ftTable[monthKey]?.[profile.tariffId];
  return rate != null
    ? `${formatFtRate(rate)} บาท/หน่วย · เดือน ${formatMonthKeyBE(monthKey)}`
    : 'ยังไม่มีค่า Ft';
}
