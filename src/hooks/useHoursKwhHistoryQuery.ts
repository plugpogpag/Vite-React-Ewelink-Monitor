import { useMutation, useQueryClient } from '@tanstack/react-query';
import { requestHoursKwh } from '@/utils/api';
import { parseHoursKwhData } from '@/billing/parseHoursKwh';
import { buildHoursKwhRows, getHoursKwhEndIndex } from '@/billing/hoursKwhRows';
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
};

type FetchInput = {
  meters: Meter[];
  rangeStartMs: number;
};

type FetchResult = {
  series: DeviceHourSeries[];
  fetchedAt: number;
};

export function useHoursKwhHistoryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ meters, rangeStartMs }: FetchInput): Promise<FetchResult> => {
      const asOf = Date.now();
      const asOfHourMs = Math.floor(asOf / HOUR_MS) * HOUR_MS;
      const series: DeviceHourSeries[] = [];

      for (let i = 0; i < meters.length; i += 1) {
        const meter = meters[i]!;
        const end = getHoursKwhEndIndex(rangeStartMs, asOf);

        const payload = await queryClient.fetchQuery({
          queryKey: queryKeys.hoursKwh(meter.id, rangeStartMs, asOfHourMs),
          queryFn: async () => {
            return requestHoursKwh(meter.id, meter.apikey, { start: 0, end });
          },
          staleTime: 60_000,
        });

        const hex = extractNestedString(payload, 'hoursKwhData');
        if (!hex) {
          throw new Error(`${meter.name}: อุปกรณ์ไม่คืน hoursKwhData`);
        }

        series.push({
          deviceId: meter.id,
          rows: buildHoursKwhRows(parseHoursKwhData(hex), asOf),
        });

        if (i < meters.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, FETCH_GAP_MS));
        }
      }

      return { series, fetchedAt: asOf };
    },
  });
}
