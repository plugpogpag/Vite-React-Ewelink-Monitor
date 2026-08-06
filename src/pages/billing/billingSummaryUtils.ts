import { formatBaht, formatFtRate, formatKwh } from '@/billing/moneyFormat';
import { getFtForTariff } from '@/billing/ft';
import { describeFtMonthForCycle, ftMonthKeyForCycle } from '@/billing/ftMonth';
import { resolveFtMonthKeyForCycle } from '@/billing/runBilling';
import type { BillingCycle, BillingProfile, BillingReport } from '@/billing/types';
import { formatBangkokRange, formatMonthKeyBE } from '@/utils/dateFormat';

export type BillingSummaryLines = {
  line: string;
  ftLine: string;
};

function describeProfileFtMonth(
  profile: BillingProfile,
  cycle: BillingCycle,
  ftMonthKey: string,
): string {
  if (profile.ftMonthMode === 'fixed') {
    return `ใช้ Ft เดือน ${formatMonthKeyBE(ftMonthKey)} (ล็อกเดือน)`;
  }
  return describeFtMonthForCycle(cycle);
}

export function buildBillingSummaryLines(
  profile: BillingProfile,
  cycle: BillingCycle,
  report: BillingReport | undefined,
): BillingSummaryLines {
  const ftMonthKey = resolveFtMonthKeyForCycle(cycle, profile);

  if (report) {
    return {
      line: `${formatBangkokRange(cycle.startAt, cycle.endAt)} · ${formatKwh(report.totalKWh)} หน่วย · ${formatBaht(report.breakdown.grandTotal)} บาท`,
      ftLine: `Ft เดือน ${formatMonthKeyBE(report.ftMonthKey ?? ftMonthKeyForCycle(cycle))} · ${formatFtRate(report.ftBahtPerKwh)} (${report.ftSource})`,
    };
  }

  const ft =
    profile.ftManualBahtPerKwh != null
      ? { bahtPerKwh: profile.ftManualBahtPerKwh, source: 'manual' as const }
      : getFtForTariff(profile.tariffId, ftMonthKey);

  const monthLabel = describeProfileFtMonth(profile, cycle, ftMonthKey);

  return {
    line: `${formatBangkokRange(cycle.startAt, cycle.endAt)} · สถานะ ${cycle.status} · อุปกรณ์ ${profile.deviceIds.length} เครื่อง`,
    ftLine: ft
      ? `${monthLabel} · ${formatFtRate(ft.bahtPerKwh)} บาท/หน่วย`
      : `${monthLabel} · ยังไม่มีค่า (จะดึงตอนคำนวณ)`,
  };
}
