import { listCycles, getReport, getBillingProfile, upsertCycle } from './store';
import { buildDefaultCycle } from './cycle';
import { refreshFtAuto } from './ensureFt';
import { ftMonthKeyForCycle } from './ftMonth';
import { markCycleFailed, runBillingForCycle } from './runBilling';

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

export async function catchupPendingCycles(): Promise<void> {
  await ensureCurrentCycle();
  await scheduleFtRefreshAlarm();
  void runScheduledFtRefresh().catch((err) => console.warn('[billing] Ft refresh', err));

  const cycles = await listCycles();
  const now = Date.now();

  for (const cycle of cycles) {
    if (cycle.status === 'completed') continue;
    const report = await getReport(cycle.id);
    if (report) {
      await upsertCycle({ ...cycle, status: 'completed' });
      continue;
    }
    if (now < cycle.endAt) continue;

    try {
      await runBillingForCycle(cycle);
    } catch (err) {
      await markCycleFailed(cycle, err instanceof Error ? err.message : String(err));
    }
  }

  await scheduleCycleAlarms();
}

export function isBillingAlarm(name: string): boolean {
  return name.startsWith(ALARM_PREFIX);
}

export function isFtRefreshAlarm(name: string): boolean {
  return name === FT_REFRESH_ALARM;
}

export function cycleIdFromAlarm(name: string): string {
  return name.slice(ALARM_PREFIX.length);
}
