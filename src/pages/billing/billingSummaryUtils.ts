import { formatBaht, formatFtRate, formatKwh } from '@/billing/moneyFormat';
import { getFtForTariff } from '@/billing/ft';
import { describeFtMonthForCycle, ftMonthKeyForCycle } from '@/billing/ftMonth';
import { resolveFtMonthKeyForCycle } from '@/billing/runBilling';
import type { BillingCycle, BillingProfile, BillingReport } from '@/billing/types';
import { formatBangkokDateTime, formatBangkokRange, formatMonthKeyBE } from '@/utils/dateFormat';

export type BillingSummaryLines = {
  line: string;
  ftLine: string;
  forecastLine: string;
};

export const CYCLE_STATUS_LABEL: Record<BillingCycle['status'], string> = {
  pending: 'กำลังใช้งาน',
  completed: 'ปิดรอบแล้ว',
  failed: 'คำนวณไม่สำเร็จ',
};

/** ป้ายยอดชั่วคราว — ว่างเมื่อเป็นยอดจบรอบ */
export function preliminaryLabel(report: BillingReport): string {
  if (report.waiting) {
    const names = report.waiting.energy
      .filter((d) => d.awaitingImport)
      .map((d) => report.perDevice.find((p) => p.deviceId === d.deviceId)?.name ?? d.deviceId);
    return `ยอดชั่วคราว รอไฟล์นำเข้าของ ${names.join(', ')}`;
  }
  return report.asOfMs == null ? '' : `ยอดชั่วคราวถึง ${formatBangkokDateTime(report.asOfMs)}`;
}

/** ยอดคาดการณ์สิ้นรอบ — ว่างเมื่อไม่มี */
export function forecastLabel(report: BillingReport): string {
  return report.forecast
    ? `คาดสิ้นรอบประมาณ ${formatKwh(report.forecast.kWh)} หน่วย · ${formatBaht(report.forecast.grandTotal)} บาท`
    : '';
}

/** คำอธิบายข้อมูลหน่วยที่ขาด — ว่างเมื่อข้อมูลครบ */
export function incompleteNote(report: BillingReport, cycleStartAt: number | undefined): string {
  if (!report.energyIncomplete || report.energyCoveredFromMs == null) return '';
  return cycleStartAt != null && report.energyCoveredFromMs <= cycleStartAt
    ? 'ข้อมูลหน่วยขาดบางชั่วโมง'
    : `ข้อมูลหน่วยไม่ครบ — มีข้อมูลตั้งแต่ ${formatBangkokDateTime(report.energyCoveredFromMs)}`;
}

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
    const preliminary = preliminaryLabel(report);
    return {
      line: `${formatBangkokRange(cycle.startAt, cycle.endAt)} · ${formatKwh(report.totalKWh)} หน่วย · ${formatBaht(report.breakdown.grandTotal)} บาท${preliminary && ` · ${preliminary}`}`,
      ftLine: `Ft เดือน ${formatMonthKeyBE(report.ftMonthKey ?? ftMonthKeyForCycle(cycle))} · ${formatFtRate(report.ftBahtPerKwh)} (${report.ftSource})`,
      forecastLine: forecastLabel(report),
    };
  }

  const ft =
    profile.ftManualBahtPerKwh != null
      ? { bahtPerKwh: profile.ftManualBahtPerKwh, source: 'manual' as const }
      : getFtForTariff(profile.tariffId, ftMonthKey);

  const monthLabel = describeProfileFtMonth(profile, cycle, ftMonthKey);

  return {
    line: `${formatBangkokRange(cycle.startAt, cycle.endAt)} · สถานะ ${CYCLE_STATUS_LABEL[cycle.status]} · อุปกรณ์ ${profile.deviceIds.length} เครื่อง`,
    ftLine: ft
      ? `${monthLabel} · ${formatFtRate(ft.bahtPerKwh)} บาท/หน่วย`
      : `${monthLabel} · ยังไม่มีค่า (จะดึงตอนคำนวณ)`,
    forecastLine: '',
  };
}
