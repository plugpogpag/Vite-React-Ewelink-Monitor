import { expect, it } from 'vitest';
import type { DeviceEnergyResult } from './aggregate';
import { projectEnergy } from './forecast';

const DAY = 24 * 60 * 60 * 1000;
const device = (kWh: number, fromDay: number, toDay: number) =>
  ({ deviceId: 'd', kWh, coveredFromMs: fromDay * DAY, coveredToMs: toDay * DAY }) as DeviceEnergyResult;
const project = (...energy: DeviceEnergyResult[]) =>
  projectEnergy(energy, 0, 30 * DAY)?.map((d) => d.kWh) ?? null;

it('extends each device at its own average rate over the days it has data for', () => {
  // 2 หน่วย/วัน ครบทุกวัน · 3 หน่วย/วัน แต่ไฟล์มีแค่ 5 วันแรก · 1 หน่วย/วัน แต่ขาดต้นรอบ
  expect(project(device(20, 0, 10), device(15, 0, 5), device(6, 4, 10))).toEqual([60, 90, 30]);
});

it('does not guess from less than a day of data', () => {
  expect(project(device(20, 0, 10), device(1, 0, 0.5))).toBeNull();
});
