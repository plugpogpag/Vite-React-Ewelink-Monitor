import type { BillingCycle, CycleAnchor, CycleTemplate } from './types';
import { DEFAULT_CYCLE_TEMPLATE } from './types';

const BANGKOK_OFFSET = '+07:00';

/** Half-open: start <= t < end */
export function inHalfOpen(startAt: number, endAt: number, t: number): boolean {
  return t >= startAt && t < endAt;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Build ms for local Bangkok wall time without dayjs-timezone plugin. */
export function bangkokMs(
  year: number,
  month1to12: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
): number {
  const iso = `${year}-${pad2(month1to12)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${BANGKOK_OFFSET}`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid Bangkok datetime: ${iso}`);
  }
  return ms;
}

/** Selected start day at 17:00:00 — first included hour is 17:00-18:00. */
export function cycleStartMs(year: number, month1to12: number, day: number): number {
  return bangkokMs(year, month1to12, day, 17, 0, 0);
}

/** Exclusive end at 17:00:00 — last included hour is 16:00-17:00. */
export function cycleEndMs(year: number, month1to12: number, day: number): number {
  return bangkokMs(year, month1to12, day, 17, 0, 0);
}

function addMonths(year: number, month1to12: number, delta: number): { year: number; month: number } {
  const idx = year * 12 + (month1to12 - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function buildDefaultCycle(
  anchor: CycleAnchor,
  template: CycleTemplate = DEFAULT_CYCLE_TEMPLATE,
): BillingCycle {
  const startAt = cycleStartMs(anchor.year, anchor.month, template.dayOfMonth);
  const endMonth = addMonths(anchor.year, anchor.month, 1);
  const endAt = cycleEndMs(endMonth.year, endMonth.month, template.dayOfMonth);
  return {
    id: `cycle-${startAt}`,
    startAt,
    endAt,
    status: 'pending',
  };
}

function bangkokYmd(ms: number): { year: number; month: number; day: number } {
  const shifted = new Date(ms + 7 * 60 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** Snap cycle instants to 17:00:00 (hour 17:00-18:00 … 16:00-17:00). */
export function withCycleClockTimes(cycle: BillingCycle): BillingCycle {
  const s = bangkokYmd(cycle.startAt);
  const e = bangkokYmd(cycle.endAt);
  const startAt = cycleStartMs(s.year, s.month, s.day);
  let endAt = cycleEndMs(e.year, e.month, e.day);
  if (endAt <= startAt) {
    endAt += 24 * 60 * 60 * 1000;
  }
  if (startAt === cycle.startAt && endAt === cycle.endAt) return cycle;
  // คง id เดิม — ถ้าสร้างใหม่จากวันที่ อาจตรงกับรอบที่ปิดแล้วและเขียนทับบิลนั้น
  return { ...cycle, startAt, endAt };
}

/** รอบถัดไปเริ่มตรงที่รอบก่อนจบ ไม่ทับและไม่เว้นวัน แล้วจบวันเดียวกันของเดือนถัดไป */
export function nextCycleFromPrevious(prev: BillingCycle, cycles: BillingCycle[] = []): BillingCycle {
  const { year, month, day } = bangkokYmd(prev.endAt);
  const end = addMonths(year, month, 1);
  let id = `cycle-${prev.endAt}`;
  // รอบที่เคยแก้วันเริ่มยังใช้ id จากวันเดิม ถ้าชนกันจะเขียนทับบิลที่ปิดแล้ว
  while (cycles.some((c) => c.id === id)) id += '-next';
  return {
    id,
    startAt: prev.endAt,
    endAt: cycleEndMs(end.year, end.month, Math.min(28, day)),
    status: 'pending',
  };
}

export function latestCycle(cycles: BillingCycle[]): BillingCycle {
  return cycles.reduce((a, b) => (b.endAt > a.endAt ? b : a));
}

/** รอบที่แก้ไขได้ — ถ้ารอบล่าสุดปิดแล้ว ให้รอบใหม่ที่ต่อจากบิลนั้น ไม่ใช่ตัวบิลที่ปิดแล้ว */
export function editableCycle(cycles: BillingCycle[]): BillingCycle | null {
  const pending = cycles.find((c) => c.status === 'pending');
  if (pending || cycles.length === 0) return pending ?? null;
  const latest = latestCycle(cycles);
  return latest.status === 'completed' ? nextCycleFromPrevious(latest, cycles) : latest;
}
