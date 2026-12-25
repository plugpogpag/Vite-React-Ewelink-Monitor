import type { EwelinkDevice } from '@/utils/api';
import { importCoveredTo, type EnergyImport } from './energyImportStore';
import { supportsHourlyKwh } from './hourlySupport';
import type { BillingCycle } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** เริ่มเตือนเรื่องไฟล์เก่าก่อนจบรอบกี่วัน */
const REMIND_DAYS = 3;

export type ImportGap = {
  name: string;
  /** ไฟล์มีข้อมูลถึงเวลานี้ — null เมื่อยังไม่มีไฟล์เลย */
  coveredTo: number | null;
};

/** เครื่องในบิลที่ไม่มีประวัติบนคลาวด์ และไฟล์นำเข้ายังไม่ถึงสิ้นรอบ */
export function findImportGaps(
  deviceIds: string[],
  devices: EwelinkDevice[],
  imports: EnergyImport[],
  cycle: BillingCycle,
  now: number,
): ImportGap[] {
  if (cycle.status === 'completed') return [];
  const nearEnd = now >= cycle.endAt - REMIND_DAYS * DAY_MS;

  return devices
    .map((d) => d.itemData)
    .filter((item) => deviceIds.includes(item.deviceid) && !supportsHourlyKwh(item))
    .map((item) => {
      const file = imports.find((i) => i.deviceId === item.deviceid);
      return { name: item.name || item.deviceid, coveredTo: file ? importCoveredTo(file) : null };
    })
    .filter((gap) => gap.coveredTo == null || (nearEnd && gap.coveredTo < cycle.endAt));
}
