import { calculateBill } from './calculator';
import { aggregateEnergy } from './aggregate';
import { ensureFtForMonth } from './ensureFt';
import { ftMonthKeyForCycle } from './ftMonth';
import { getBillingProfile, saveReport, upsertCycle } from './store';
import type { BillingCycle, BillingReport } from './types';
import { buildDefaultCycle } from './cycle';
import { resolveDeviceNames } from '@/utils/api';

/** Which Ft month a cycle will use, respecting profile mode. */
export function resolveFtMonthKeyForCycle(
  cycle: BillingCycle,
  profile: Awaited<ReturnType<typeof getBillingProfile>>,
): string {
  if (profile.ftMonthMode === 'fixed') return profile.ftMonthKey;
  return ftMonthKeyForCycle(cycle);
}

/** Aggregate + calculate + persist report for one cycle. */
export async function runBillingForCycle(cycle: BillingCycle): Promise<BillingReport> {
  const profile = await getBillingProfile();
  if (profile.deviceIds.length === 0) {
    throw new Error('ยังไม่ได้เลือกอุปกรณ์ในโปรไฟล์บิล');
  }

  const ftMonthKey = resolveFtMonthKeyForCycle(cycle, profile);
  const ft = await ensureFtForMonth(ftMonthKey, profile.tariffId, profile);

  const { perDevice, totalKWh, incomplete, coveredFromMs } = await aggregateEnergy(
    profile.deviceIds,
    cycle.startAt,
    cycle.endAt,
  );

  const deviceNames = await resolveDeviceNames(profile.deviceIds);

  const breakdown = calculateBill({
    tariffId: profile.tariffId,
    kWh: totalKWh,
    ftBahtPerKwh: ft.bahtPerKwh,
    demandKw: profile.demandKwManual,
  });

  const report: BillingReport = {
    cycleId: cycle.id,
    createdAt: Date.now(),
    tariffId: profile.tariffId,
    ftMonthKey,
    ftBahtPerKwh: ft.bahtPerKwh,
    ftSource: ft.source,
    perDevice: perDevice.map((d) => ({
      deviceId: d.deviceId,
      name: deviceNames[d.deviceId] ?? d.deviceId,
      kWh: d.kWh,
      source: d.source,
    })),
    totalKWh,
    breakdown,
    energyIncomplete: incomplete || undefined,
    energyCoveredFromMs: incomplete ? coveredFromMs : undefined,
  };

  await saveReport(report);
  await upsertCycle({ ...cycle, status: 'completed' });

  // Ensure next pending cycle exists
  const next = buildDefaultCycle(
    (() => {
      const shifted = new Date(cycle.endAt + 7 * 60 * 60 * 1000);
      return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 };
    })(),
    profile.template,
  );
  await upsertCycle(next);

  return report;
}

export async function markCycleFailed(cycle: BillingCycle, message: string): Promise<void> {
  await upsertCycle({ ...cycle, status: 'failed' });
  console.error('[billing]', cycle.id, message);
}
