import { useMutation, useQueryClient } from '@tanstack/react-query';
import { requestHoursKwh } from '@/utils/api';
import { getEnergyImportForDevice } from '@/billing/energyImportStore';
import { mergedHistoryRows } from '@/billing/mergeHourlyEnergy';
import { parseHoursKwhData } from '@/billing/parseHoursKwh';
import { getHoursKwhEndIndex } from '@/billing/hoursKwhRows';
import type { DeviceHourSeries } from '@/billing/energyHistoryPivot';
import { queryKeys } from './queryKeys';

const FETCH_GAP_MS = 400;
const HOUR_MS = 60 * 60 * 1000;

export function extractNestedString(payload: unknown, key: string): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const direct = obj[key];
  if (typeof direct === 'string' && direct.length >= 3) return direct;
  for (const nestKey of ['params', 'config'] as const) {
    const nest = obj[nestKey];
    if (nest && typeof nest === 'object') {
      const v = (nest as Record<string, unknown>)[key];
      if (typeof v === 'string' && v.length >= 3) return v;
    }
  }
  return null;
}

type Meter = {
  id: string;
  name: string;
  apikey?: string;
  /** false = ไม่รองรับประวัติรายชั่วโมงจากคลาวด์ ใช้แค่ไฟล์ที่นำเข้า */
  hourly?: boolean;
};

type FetchInput = {
  meters: Meter[];
};

type FetchResult = {
  series: DeviceHourSeries[];
  fetchedAt: number;
  warnings: string[];
};

export function useHoursKwhHistoryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ meters }: FetchInput): Promise<FetchResult> => {
      const asOf = Date.now();
      const asOfHourMs = Math.floor(asOf / HOUR_MS) * HOUR_MS;
      const series: DeviceHourSeries[] = [];
      const warnings: string[] = [];
      const end = getHoursKwhEndIndex(0, asOf);

      for (let i = 0; i < meters.length; i += 1) {
        const meter = meters[i]!;
        let hourlyKwh: number[] = [];
        const tryLive = Boolean(meter.apikey) && meter.hourly !== false;
        let liveMissing = !tryLive;

        if (tryLive) {
          try {
            const payload = await queryClient.fetchQuery({
              queryKey: queryKeys.hoursKwh(meter.id, 0, asOfHourMs),
              queryFn: async () => {
                return requestHoursKwh(meter.id, meter.apikey, { start: 0, end });
              },
              staleTime: 60_000,
            });
            const hex = extractNestedString(payload, 'hoursKwhData');
            if (hex) hourlyKwh = parseHoursKwhData(hex);
            else liveMissing = true;
          } catch {
            liveMissing = true;
          }
        }

        const energyImport = await getEnergyImportForDevice(meter.id);
        const rows = mergedHistoryRows({
          hourlyKwh,
          importPoints: energyImport?.points ?? [],
          asOfMs: asOf,
          anchorDayMs: energyImport?.anchorDayMs,
        });
        if (rows.length === 0) {
          // ข้ามเครื่องนี้ไป แต่ยังแสดงเครื่องอื่นต่อ (เช่น ปลั๊กที่ไม่มีประวัติรายชั่วโมง)
          warnings.push(`${meter.name}: ไม่มีประวัติหน่วย — นำเข้าไฟล์ XLSX จาก eWeLink Web`);
        } else {
          if (liveMissing) {
            if (meter.hourly !== false) {
              warnings.push(`${meter.name}: มิเตอร์ไม่คืนประวัติ ใช้ไฟล์ที่นำเข้าแทน`);
            }
          }
          series.push({ deviceId: meter.id, rows });
        }

        if (i < meters.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, FETCH_GAP_MS));
        }
      }

      if (series.length === 0) throw new Error(warnings.join(' · ') || 'ไม่มีประวัติรายชั่วโมง');
      return { series, fetchedAt: asOf, warnings };
    },
  });
}
