import { listCycles, getReport, getBillingProfile, upsertCycle } from './store';
import { buildDefaultCycle } from './cycle';
import { importCoveredTo, listEnergyImports } from './energyImportStore';
import { refreshFtAuto } from './ensureFt';
import { ftMonthKeyForCycle } from './ftMonth';
import { markCycleFailed, runBillingForCycle } from './runBilling';
import type { BillingCycle } from './types';

const ALARM_PREFIX = 'billing-cycle-end:';
export const FT_REFRESH_ALARM = 'billing-ft-refresh';

export async function ensureCurrentCycle(): Promise<void> {
  const cycles = await listCycles();
  if (cycles.length > 0) return;
  const profile = await getBillingProfile();
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const cycle = buildDefaultCycle(
    { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 },
    profile.template,
  );
  await upsertCycle(cycle);
}

export async function scheduleCycleAlarms(): Promise<void> {
  if (!chrome.alarms) return;
  const cycles = await listCycles();
  const pending = cycles.filter((c) => c.status === 'pending');
  for (const c of pending) {
    if (await isWaitingForImport(c)) continue; // ปิดเมื่อมีไฟล์ใหม่ ไม่ใช่ตามเวลา
    const when = Math.max(c.endAt, Date.now() + 5_000);
    await chrome.alarms.create(`${ALARM_PREFIX}${c.id}`, { when });
  }
}

/** Daily alarm: refresh Ft for current month + pending cycle end months. */
export async function scheduleFtRefreshAlarm(): Promise<void> {
  if (!chrome.alarms) return;
  await chrome.alarms.create(FT_REFRESH_ALARM, {
    delayInMinutes: 1,
    periodInMinutes: 60 * 24,
  });
}

export async function runScheduledFtRefresh(): Promise<void> {
  const cycles = await listCycles();
  const pendingEnds = cycles
    .filter((c) => c.status === 'pending')
    .map((c) => ftMonthKeyForCycle(c));
  const ok = await refreshFtAuto(pendingEnds);
  console.log('[billing] Ft auto refresh', ok);
}

/** รอบจบแล้วแต่ไฟล์ของปลั๊กในบิลยังไม่ถึงสิ้นรอบ — ยังไม่ต้องคำนวณซ้ำ */
async function isWaitingForImport(cycle: BillingCycle): Promise<boolean> {
  const waiting = (await getReport(cycle.id))?.waiting;
  if (waiting?.endAt !== cycle.endAt) return false;
  const { deviceIds } = await getBillingProfile();
  const imports = await listEnergyImports();
  return waiting.energy.some((d) => {
    if (!d.awaitingImport || !deviceIds.includes(d.deviceId)) return false;
    const file = imports.find((i) => i.deviceId === d.deviceId);
    return !file || importCoveredTo(file) < cycle.endAt;
  });
}

async function billEndedCyclesNow(): Promise<void> {
  for (const cycle of await listCycles()) {
    if (cycle.status === 'completed') continue;
    const report = await getReport(cycle.id);
    if (report && report.asOfMs == null) {
      await upsertCycle({ ...cycle, status: 'completed' });
      continue;
    }
    if (Date.now() < cycle.endAt || (await isWaitingForImport(cycle))) continue;

    try {
      await runBillingForCycle(cycle);
    } catch (err) {
      await markCycleFailed(cycle, err instanceof Error ? err.message : String(err));
    }
  }

  await scheduleCycleAlarms();
}

let billing: Promise<void> = Promise.resolve();

/** ปิดรอบที่จบแล้ว — ทำทีละครั้ง เพราะ alarm, ไฟล์ใหม่ และการเปิด service worker มาพร้อมกันได้ */
export function billEndedCycles(): Promise<void> {
  const run = billing.then(billEndedCyclesNow);
  billing = run.catch(() => undefined);
  return run;
}

export async function catchupPendingCycles(): Promise<void> {
  await ensureCurrentCycle();
  await scheduleFtRefreshAlarm();
  void runScheduledFtRefresh().catch((err) => console.warn('[billing] Ft refresh', err));
  await billEndedCycles();
}

export function isBillingAlarm(name: string): boolean {
  return name.startsWith(ALARM_PREFIX);
}

export function isFtRefreshAlarm(name: string): boolean {
  return name === FT_REFRESH_ALARM;
}
