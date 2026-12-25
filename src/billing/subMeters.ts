import type { DeviceHourSeries } from './energyHistoryPivot';

const SUB_METERS_KEY = 'energy_sub_meters';

/** โปรไฟล์ = มิเตอร์หลัก ลบด้วยมิเตอร์ย่อยที่ต่ออยู่ข้างใน ตั้งชื่อเองได้ */
export type SubMeterRule = {
  id: string;
  name?: string;
  mainId: string;
  subIds: string[];
};

export async function loadSubMeterRules(): Promise<SubMeterRule[]> {
  const result = await chrome.storage.local.get(SUB_METERS_KEY);
  const stored = (result[SUB_METERS_KEY] as (Omit<SubMeterRule, 'id'> & { id?: string })[] | undefined) ?? [];
  // คู่มิเตอร์จากรุ่น 1.2.x ยังไม่มี id และตอนนั้นมีได้คู่เดียวต่อมิเตอร์หลัก
  return stored.map((r) => ({ ...r, id: r.id ?? `profile:${r.mainId}` }));
}

export async function saveSubMeterRules(rules: SubMeterRule[]): Promise<void> {
  const clean = rules
    .map((r) => ({ ...r, subIds: r.subIds.filter((id) => id && id !== r.mainId) }))
    .filter((r) => r.mainId && r.subIds.length > 0);
  await chrome.storage.local.set({ [SUB_METERS_KEY]: clean });
}

/** มิเตอร์จริงที่ต้องดึง สำหรับรายการที่เลือก (มิเตอร์หรือโปรไฟล์) */
export function meterIdsToFetch(selectedIds: string[], rules: SubMeterRule[]): string[] {
  const ids = selectedIds.flatMap((id) => {
    const rule = rules.find((r) => r.id === id);
    return rule ? [rule.mainId, ...rule.subIds] : [id];
  });
  return [...new Set(ids)];
}

/** มิเตอร์ทั้งหมดที่ซ้อนอยู่ใต้ rootIds ทุกชั้น */
function metersInside(rootIds: string[], rules: SubMeterRule[]): Set<string> {
  const inside = new Set<string>();
  const queue = [...rootIds];
  while (queue.length > 0) {
    const id = queue.pop()!;
    for (const sub of rules.filter((r) => r.mainId === id).flatMap((r) => r.subIds)) {
      if (inside.has(sub)) continue;
      inside.add(sub);
      queue.push(sub);
    }
  }
  return inside;
}

/**
 * รายการที่เอาไปบวกเป็นยอดรวมได้โดยไม่นับซ้ำ
 * ตัดรายการที่หน่วยอยู่ในรายการอื่นที่เลือกไว้แล้ว (เช่น เลือกทั้งมิเตอร์หลักและมิเตอร์ย่อย)
 * shortcut: สองโปรไฟล์ของมิเตอร์หลักเดียวกันนับแค่ตัวแรก — ถ้าต้องการยอดเต็มให้เลือกมิเตอร์หลัก
 */
export function idsForTotal(selectedIds: string[], rules: SubMeterRule[]): string[] {
  const items = selectedIds.map((id) => {
    const rule = rules.find((r) => r.id === id);
    const mainId = rule?.mainId ?? id;
    const subIds = rule?.subIds ?? [];
    return {
      id,
      mainId,
      isProfile: Boolean(rule),
      inside: metersInside([mainId], rules),
      removed: new Set([...subIds, ...metersInside(subIds, rules)]),
    };
  });
  // ตัวที่ครอบคลุมมากกว่าก่อน และมิเตอร์เต็มก่อนโปรไฟล์ของมันเอง
  items.sort((a, b) => b.inside.size - a.inside.size || Number(a.isProfile) - Number(b.isProfile));

  const counted: typeof items = [];
  for (const item of items) {
    const covered = counted.some(
      (c) => (c.mainId === item.mainId || c.inside.has(item.mainId)) && !c.removed.has(item.mainId),
    );
    if (!covered) counted.push(item);
  }
  return selectedIds.filter((id) => counted.some((c) => c.id === id));
}

export type ProfileSeriesResult = {
  /** หนึ่งชุดต่อโปรไฟล์ โดย deviceId คือ id ของโปรไฟล์ */
  series: DeviceHourSeries[];
  /** profileId → มิเตอร์ย่อยที่ไม่มีข้อมูล จึงยังไม่ถูกหัก */
  missingSubs: Record<string, string[]>;
  /** จำนวนชั่วโมงที่ผลลบติดลบแล้วปัดเป็น 0 ต่อ profileId */
  clampedHours: Record<string, number>;
};

/** คำนวณหน่วยของโปรไฟล์: มิเตอร์หลักลบมิเตอร์ย่อยทีละชั่วโมง (จับคู่ด้วย startMs) */
export function buildProfileSeries(
  meterSeries: DeviceHourSeries[],
  rules: SubMeterRule[],
): ProfileSeriesResult {
  const byId = new Map(meterSeries.map((s) => [s.deviceId, s.rows]));
  const result: ProfileSeriesResult = { series: [], missingSubs: {}, clampedHours: {} };

  for (const rule of rules) {
    const mainRows = byId.get(rule.mainId);
    if (!mainRows) continue;

    // มิเตอร์ย่อยที่ซ้อนอยู่ใต้มิเตอร์ย่อยอีกตัวถูกหักไปกับตัวนั้นแล้ว
    const subIds = idsForTotal(rule.subIds.filter((id) => byId.has(id)), rules);
    const missing = idsForTotal(rule.subIds, rules).filter((id) => !byId.has(id));
    if (missing.length > 0) result.missingSubs[rule.id] = missing;

    const subByMs = new Map<number, number>();
    for (const row of subIds.flatMap((id) => byId.get(id)!)) {
      subByMs.set(row.startMs, (subByMs.get(row.startMs) ?? 0) + row.consumption);
    }

    let clamped = 0;
    const rows = mainRows.map((row) => {
      const net = row.consumption - (subByMs.get(row.startMs) ?? 0);
      if (net < 0) clamped += 1;
      return { ...row, consumption: Math.max(0, Math.round(net * 1000) / 1000) };
    });
    if (clamped > 0) result.clampedHours[rule.id] = clamped;
    result.series.push({ deviceId: rule.id, rows });
  }
  return result;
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
    // ทุกตัวที่ซ้อนอยู่ข้างในจากทุกโปรไฟล์ แต่หักแค่ชั้นบนสุด เพราะหน่วยชั้นล่างรวมอยู่ในนั้นแล้ว
    const inside = [...metersInside([d.deviceId], rules)];
    const subs = idsForTotal(inside.filter((id) => id !== d.deviceId && kwhById.has(id)), rules);
    if (subs.length === 0) return d;
    netted[d.deviceId] = subs;
    const net = d.kWh - subs.reduce((acc, id) => acc + kwhById.get(id)!, 0);
    return { ...d, kWh: Math.max(0, Math.round(net * 1000) / 1000) };
  });
  return { perDevice: out, netted };
}
