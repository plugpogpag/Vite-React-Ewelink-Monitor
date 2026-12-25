import type { DeviceHourSeries } from './energyHistoryPivot';

const SUB_METERS_KEY = 'energy_sub_meters';

/** มิเตอร์หลัก (เช่น ทั้งชั้น) ที่มีมิเตอร์ย่อย (เช่น ปลั๊กไฟ) วัดซ้อนอยู่ข้างใน */
export type SubMeterRule = {
  mainId: string;
  subIds: string[];
};

export async function loadSubMeterRules(): Promise<SubMeterRule[]> {
  const result = await chrome.storage.local.get(SUB_METERS_KEY);
  return (result[SUB_METERS_KEY] as SubMeterRule[] | undefined) ?? [];
}

export async function saveSubMeterRules(rules: SubMeterRule[]): Promise<void> {
  const clean = rules
    .map((r) => ({ mainId: r.mainId, subIds: r.subIds.filter((id) => id && id !== r.mainId) }))
    .filter((r) => r.mainId && r.subIds.length > 0);
  await chrome.storage.local.set({ [SUB_METERS_KEY]: clean });
}

/** ids ที่ต้องดึงเพิ่ม เพื่อให้หักลบมิเตอร์หลักที่เลือกได้ */
export function withRequiredSubMeters(ids: string[], rules: SubMeterRule[]): string[] {
  const out = [...ids];
  for (const rule of rules) {
    if (!ids.includes(rule.mainId)) continue;
    for (const sub of rule.subIds) if (!out.includes(sub)) out.push(sub);
  }
  return out;
}

export type NetSeriesResult = {
  series: DeviceHourSeries[];
  /** mainId → subIds ที่หักออกจริง */
  netted: Record<string, string[]>;
  /** จำนวนชั่วโมงที่ผลลบติดลบแล้วปัดเป็น 0 ต่อ mainId */
  clampedHours: Record<string, number>;
};

/**
 * หักหน่วยของมิเตอร์ย่อยออกจากมิเตอร์หลักทีละชั่วโมง (จับคู่ด้วย startMs)
 * เพื่อให้แต่ละคอลัมน์ไม่ซ้อนกัน และผลรวมทุกคอลัมน์ = หน่วยจริง
 */
export function applySubMeterNetting(
  series: DeviceHourSeries[],
  rules: SubMeterRule[],
): NetSeriesResult {
  const byId = new Map(series.map((s) => [s.deviceId, s]));
  const netted: Record<string, string[]> = {};
  const clampedHours: Record<string, number> = {};

  const out = series.map((s) => {
    const rule = rules.find((r) => r.mainId === s.deviceId);
    const subs = (rule?.subIds ?? []).filter((id) => id !== s.deviceId && byId.has(id));
    if (subs.length === 0) return s;

    const subByMs = new Map<number, number>();
    for (const id of subs) {
      for (const row of byId.get(id)!.rows) {
        subByMs.set(row.startMs, (subByMs.get(row.startMs) ?? 0) + row.consumption);
      }
    }

    let clamped = 0;
    const rows = s.rows.map((row) => {
      const net = row.consumption - (subByMs.get(row.startMs) ?? 0);
      if (net < 0) clamped += 1;
      return { ...row, consumption: Math.max(0, Math.round(net * 1000) / 1000) };
    });
    netted[s.deviceId] = subs;
    if (clamped > 0) clampedHours[s.deviceId] = clamped;
    return { deviceId: s.deviceId, rows };
  });

  return { series: out, netted, clampedHours };
}

/**
 * หักหน่วยรวมทั้งรอบของมิเตอร์ย่อยออกจากมิเตอร์หลัก (ใช้กับบิล)
 * หักเฉพาะมิเตอร์ย่อยที่อยู่ในรายการด้วย — ถ้าไม่มี ก็ไม่ได้นับซ้ำอยู่แล้ว
 */
export function netPeriodKwh<T extends { deviceId: string; kWh: number }>(
  perDevice: T[],
  rules: SubMeterRule[],
): { perDevice: T[]; netted: Record<string, string[]> } {
  const kwhById = new Map(perDevice.map((d) => [d.deviceId, d.kWh]));
  const netted: Record<string, string[]> = {};
  const out = perDevice.map((d) => {
    const rule = rules.find((r) => r.mainId === d.deviceId);
    const subs = (rule?.subIds ?? []).filter((id) => id !== d.deviceId && kwhById.has(id));
    if (subs.length === 0) return d;
    netted[d.deviceId] = subs;
    const net = d.kWh - subs.reduce((acc, id) => acc + kwhById.get(id)!, 0);
    return { ...d, kWh: Math.max(0, Math.round(net * 1000) / 1000) };
  });
  return { perDevice: out, netted };
}

