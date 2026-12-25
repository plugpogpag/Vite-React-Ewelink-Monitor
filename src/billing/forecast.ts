import type { DeviceEnergyResult } from './aggregate';
import { roundKwh } from './money';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * หน่วยของแต่ละเครื่องเมื่อถึงสิ้นรอบ ถ้าใช้ในอัตราเฉลี่ยเท่าที่ผ่านมา
 * คิดจากช่วงที่เครื่องนั้นมีข้อมูลจริง เพราะไฟล์นำเข้าของปลั๊กมักเก่ากว่ามิเตอร์
 * คืน null เมื่อมีเครื่องที่ข้อมูลไม่ถึง 1 วัน — ยังเดาไม่ได้
 */
export function projectEnergy(
  energy: DeviceEnergyResult[],
  startAt: number,
  endAt: number,
): DeviceEnergyResult[] | null {
  if (energy.some((d) => d.coveredToMs - d.coveredFromMs < DAY_MS)) return null;
  return energy.map((d) => ({
    ...d,
    kWh: roundKwh((d.kWh * (endAt - startAt)) / (d.coveredToMs - d.coveredFromMs)),
  }));
}
