import type { BillingCycle, BillingProfile, BillingReport } from './types';
import { DEFAULT_CYCLE_TEMPLATE, currentFtMonthKey } from './types';

const PROFILE_KEY = 'billing_profile';
const CYCLES_KEY = 'billing_cycles';
const REPORTS_KEY = 'billing_reports';

export function defaultBillingProfile(): BillingProfile {
  return {
    deviceIds: [],
    tariffId: '1.1',
    ftMonthKey: currentFtMonthKey(),
    ftMonthMode: 'cycle-end',
    template: { ...DEFAULT_CYCLE_TEMPLATE },
  };
}

export async function getBillingProfile(): Promise<BillingProfile> {
  const result = await chrome.storage.local.get(PROFILE_KEY);
  const stored = result[PROFILE_KEY] as BillingProfile | undefined;
  if (!stored) return defaultBillingProfile();
  return {
    ...defaultBillingProfile(),
    ...stored,
    template: {
      ...DEFAULT_CYCLE_TEMPLATE,
      ...stored.template,
      startHour: DEFAULT_CYCLE_TEMPLATE.startHour,
      startMinute: DEFAULT_CYCLE_TEMPLATE.startMinute,
      startSecond: DEFAULT_CYCLE_TEMPLATE.startSecond,
      endHour: DEFAULT_CYCLE_TEMPLATE.endHour,
      endMinute: DEFAULT_CYCLE_TEMPLATE.endMinute,
      endSecond: DEFAULT_CYCLE_TEMPLATE.endSecond,
    },
  };
}

export async function setBillingProfile(profile: BillingProfile): Promise<void> {
  await chrome.storage.local.set({ [PROFILE_KEY]: profile });
}

export async function listCycles(): Promise<BillingCycle[]> {
  const result = await chrome.storage.local.get(CYCLES_KEY);
  const cycles = (result[CYCLES_KEY] as BillingCycle[] | undefined) ?? [];
  return [...cycles].sort((a, b) => b.startAt - a.startAt);
}

export async function upsertCycle(cycle: BillingCycle): Promise<void> {
  const cycles = await listCycles();
  const idx = cycles.findIndex((c) => c.id === cycle.id);
  if (idx >= 0) cycles[idx] = cycle;
  else cycles.push(cycle);
  await chrome.storage.local.set({ [CYCLES_KEY]: cycles });
}

export async function getReport(cycleId: string): Promise<BillingReport | null> {
  const result = await chrome.storage.local.get(REPORTS_KEY);
  const map = (result[REPORTS_KEY] as Record<string, BillingReport> | undefined) ?? {};
  return map[cycleId] ?? null;
}

export async function saveReport(report: BillingReport): Promise<void> {
  const result = await chrome.storage.local.get(REPORTS_KEY);
  const map = (result[REPORTS_KEY] as Record<string, BillingReport> | undefined) ?? {};
  map[report.cycleId] = report;
  await chrome.storage.local.set({ [REPORTS_KEY]: map });
}

export async function listReports(): Promise<BillingReport[]> {
  const result = await chrome.storage.local.get(REPORTS_KEY);
  const map = (result[REPORTS_KEY] as Record<string, BillingReport> | undefined) ?? {};
  return Object.values(map).sort((a, b) => b.createdAt - a.createdAt);
}

const CYCLE_ALARM_PREFIX = 'billing-cycle-end:';

/** Remove a billing cycle and its saved report snapshot. */
export async function deleteBillingCycle(cycleId: string): Promise<void> {
  const cycles = await listCycles();
  const nextCycles = cycles.filter((c) => c.id !== cycleId);
  if (nextCycles.length === cycles.length) {
    throw new Error('ไม่พบรอบบิลที่จะลบ');
  }
  await chrome.storage.local.set({ [CYCLES_KEY]: nextCycles });

  const result = await chrome.storage.local.get(REPORTS_KEY);
  const map = (result[REPORTS_KEY] as Record<string, BillingReport> | undefined) ?? {};
  if (map[cycleId]) {
    delete map[cycleId];
    await chrome.storage.local.set({ [REPORTS_KEY]: map });
  }

  if (chrome.alarms) {
    await chrome.alarms.clear(`${CYCLE_ALARM_PREFIX}${cycleId}`);
  }
}
