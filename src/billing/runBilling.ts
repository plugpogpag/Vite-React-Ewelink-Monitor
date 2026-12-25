import { calculateBill } from './calculator';
import { aggregateEnergy } from './aggregate';
import { ensureFtForMonth } from './ensureFt';
import { ftMonthKeyForCycle } from './ftMonth';
import { projectEnergy } from './forecast';
import { getBillingProfile, getReport, listCycles, saveReport, upsertCycle } from './store';
import type { BillingCycle, BillingReport } from './types';
import { nextCycleFromPrevious } from './cycle';
import { resolveDeviceNames } from '@/utils/api';
import { sumKwh } from './money';
import { loadSubMeterRules, netPeriodKwh } from './subMeters';

const HOUR_MS = 60 * 60 * 1000;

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

  // ก่อนจบรอบ: รวมถึงสิ้นชั่วโมงปัจจุบัน เพื่อไม่ให้ชั่วโมงที่ยังมาไม่ถึงนับเป็นข้อมูลขาด
  const now = Date.now();
  const beforeEnd = now < cycle.endAt;
  const energyEndAt = Math.min(cycle.endAt, Math.ceil(now / HOUR_MS) * HOUR_MS);
  const waited = beforeEnd ? undefined : (await getReport(cycle.id))?.waiting;
  const earlier =
    waited?.endAt === cycle.endAt
      ? waited.energy.filter((d) => !d.awaitingImport && profile.deviceIds.includes(d.deviceId))
      : [];
  const settled = earlier.filter((d) => !d.incomplete);
  const settledIds = settled.map((d) => d.deviceId);
  const aggregated = await aggregateEnergy(
    profile.deviceIds.filter((id) => !settledIds.includes(id)),
    cycle.startAt,
    energyEndAt,
  );
  // ดึงซ้ำช้าไปอาจหลุดต้นรอบ — ค่าที่มากกว่าคือครอบคลุมชั่วโมงมากกว่า
  const fetched = aggregated.perDevice.map((d) => {
    const before = earlier.find((e) => e.deviceId === d.deviceId);
    return before && before.kWh > d.kWh ? before : d;
  });
  const energy = [...settled, ...fetched].sort(
    (a, b) => profile.deviceIds.indexOf(a.deviceId) - profile.deviceIds.indexOf(b.deviceId),
  );
  const waitForImport = !beforeEnd && energy.some((d) => d.awaitingImport);
  const incomplete = energy.some((d) => d.incomplete);
  const coveredFromMs = energy.reduce((max, d) => Math.max(max, d.coveredFromMs), cycle.startAt);
  const rules = await loadSubMeterRules();
  const { perDevice, netted } = netPeriodKwh(energy, rules);
  const totalKWh = sumKwh(perDevice.map((d) => d.kWh));

  const deviceNames = await resolveDeviceNames(profile.deviceIds);

  const billFor = (kWh: number) =>
    calculateBill({
      tariffId: profile.tariffId,
      kWh,
      ftBahtPerKwh: ft.bahtPerKwh,
      demandKw: profile.demandKwManual,
    });
  const breakdown = billFor(totalKWh);

  const projected = beforeEnd ? projectEnergy(energy, cycle.startAt, cycle.endAt) : null;
  const forecastKwh =
    projected && sumKwh(netPeriodKwh(projected, rules).perDevice.map((d) => d.kWh));

  const report: BillingReport = {
    cycleId: cycle.id,
    createdAt: Date.now(),
    asOfMs: beforeEnd || waitForImport ? now : undefined,
    forecast:
      forecastKwh == null
        ? undefined
        : { kWh: forecastKwh, grandTotal: billFor(forecastKwh).grandTotal },
    waiting: waitForImport ? { endAt: cycle.endAt, energy } : undefined,
    tariffId: profile.tariffId,
    ftMonthKey,
    ftBahtPerKwh: ft.bahtPerKwh,
    ftSource: ft.source,
    perDevice: perDevice.map((d) => ({
      deviceId: d.deviceId,
      name: deviceNames[d.deviceId] ?? d.deviceId,
      excludes: netted[d.deviceId],
      kWh: d.kWh,
      source: d.source,
    })),
    totalKWh,
    breakdown,
    energyIncomplete: incomplete || undefined,
    energyCoveredFromMs: incomplete ? coveredFromMs : undefined,
  };

  await saveReport(report);
  if (beforeEnd) {
    await upsertCycle({ ...cycle, status: 'pending' });
    return report;
  }
  await upsertCycle({ ...cycle, status: waitForImport ? 'pending' : 'completed' });

  // Ensure next pending cycle exists — รอบที่รอไฟล์อาจปิดหลังรอบถัดไปถูกสร้างหรือแก้วันแล้ว
  if ((await listCycles()).some((c) => c.endAt > cycle.endAt)) return report;
  let next = nextCycleFromPrevious(cycle, profile.template);
  // รอบสั้นที่จบในเดือนเดียวกับที่เริ่ม จะได้ id เดิม — ข้ามไปเดือนถัดไป ไม่งั้นเขียนทับรอบนี้
  if (next.id === cycle.id) next = nextCycleFromPrevious(next, profile.template);
  await upsertCycle(next);

  return report;
}

export async function markCycleFailed(cycle: BillingCycle, message: string): Promise<void> {
  await upsertCycle({ ...cycle, status: 'failed' });
  console.error('[billing]', cycle.id, message);
}
