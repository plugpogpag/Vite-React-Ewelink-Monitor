import { expect, it } from 'vitest';
import type { EwelinkDevice } from '@/utils/api';
import { bangkokMs, buildDefaultCycle } from './cycle';
import type { EnergyImport } from './energyImportStore';
import { findImportGaps } from './importReminder';

const cycle = buildDefaultCycle({ year: 2026, month: 12 }); // จบ 19 ม.ค. 2027 17:00
const early = bangkokMs(2027, 1, 10, 12, 0);
const nearEnd = bangkokMs(2027, 1, 17, 12, 0);
const devices = [
  { itemData: { deviceid: 'plug', name: 'ปลั๊ก', productModel: 'S61STPB' } },
  { itemData: { deviceid: 'meter', name: 'มิเตอร์', productModel: 'POWCT' } },
] as EwelinkDevice[];
/** ไฟล์ของปลั๊ก: มีแถวครบถึง 23:00 ของวันที่ export เสมอ */
const fileTo = (month: number, day: number, year = 2027, hour = 12) =>
  [
    {
      deviceId: 'plug',
      uploadedAt: bangkokMs(year, month, day, hour, 0),
      points: [{ startMs: bangkokMs(year, month, day, 23, 0), kwh: 0 }],
    },
  ] as EnergyImport[];
const names = (imports: EnergyImport[], now: number, ids = ['plug', 'meter'], c = cycle) =>
  findImportGaps(ids, devices, imports, c, now).map((g) => g.name);

it('reminds about an old file only near the end of the cycle', () => {
  expect(names(fileTo(12, 25, 2026), early)).toEqual([]);
  expect(names(fileTo(12, 25, 2026), nearEnd)).toEqual(['ปลั๊ก']);
});

it('stops only when the file was exported after the cycle ended', () => {
  expect(names(fileTo(1, 19, 2027, 12), nearEnd)).toEqual(['ปลั๊ก']);
  expect(names(fileTo(1, 19, 2027, 17), nearEnd)).toEqual([]);
});

it('reminds at any time when a billed plug has no file', () => {
  expect(names([], early)).toEqual(['ปลั๊ก']);
  expect(names([], early, ['meter'])).toEqual([]);
});

it('says nothing about a closed cycle', () => {
  expect(names([], nearEnd, ['plug'], { ...cycle, status: 'completed' })).toEqual([]);
});
