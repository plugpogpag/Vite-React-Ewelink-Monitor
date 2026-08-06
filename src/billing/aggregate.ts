import {
  fetchDeviceStatus,
  requestHoursKwh,
  resolveDeviceApikeys,
} from '@/utils/api';
import { getEnergyImportForDevice } from './energyImportStore';
import { mergeHourlyAndImportKwh, type MergedEnergySource } from './mergeHourlyEnergy';
import { getHoursKwhEndIndex } from './hoursKwhRows';
import { parseHoursKwhData } from './parseHoursKwh';
import { sumKwh } from './money';

export type EnergySource = MergedEnergySource;

export type DeviceEnergyResult = {
  deviceId: string;
  kWh: number;
  rawDays: number;
  prorated: boolean;
  source: EnergySource;
  incomplete: boolean;
  coveredFromMs: number;
};

function extractNestedString(payload: unknown, key: string): string | null {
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

async function readAfterRequest(
  deviceId: string,
  key: string,
  immediate: unknown,
): Promise<string | null> {
  const hex = extractNestedString(immediate, key);
  if (hex) return hex;
  await new Promise((r) => setTimeout(r, 500));
  const status = await fetchDeviceStatus(deviceId);
  return extractNestedString(status, key) ?? extractNestedString(status.params, key);
}

/** Hourly energy for [startAt, endAt) via getHoursKwh + optional XLSX import. */
export async function fetchDeviceEnergyKwh(
  deviceId: string,
  startAt: number,
  endAt: number,
  asOfMs = Date.now(),
  apikey?: string,
): Promise<{
  kWh: number;
  samples: number;
  source: EnergySource;
  incomplete: boolean;
  coveredFromMs: number;
}> {
  const key = apikey ?? (await resolveDeviceApikeys([deviceId]))[deviceId];
  const energyImport = await getEnergyImportForDevice(deviceId);

  let hourlyKwh: number[] = [];
  if (key) {
    try {
      const end = getHoursKwhEndIndex(startAt, asOfMs);
      const updated = await requestHoursKwh(deviceId, key, { start: 0, end });
      const hex = await readAfterRequest(deviceId, 'hoursKwhData', updated);
      if (hex) hourlyKwh = parseHoursKwhData(hex);
    } catch {
      /* fall back to import-only when live fetch fails */
    }
  }

  if (hourlyKwh.length === 0 && !energyImport) {
    if (!key) {
      throw new Error(`ไม่พบ apikey ของอุปกรณ์ ${deviceId} — ลองรีเฟรชรายการอุปกรณ์แล้วเลือกใหม่`);
    }
    throw new Error(
      `อุปกรณ์ ${deviceId} ไม่คืนประวัติหน่วย — ลองอัปโหลดไฟล์ export จาก eWeLink Web`,
    );
  }

  const merged = mergeHourlyAndImportKwh({
    startAt,
    endAt,
    asOfMs,
    hourlyKwh,
    importPoints: energyImport?.points ?? [],
    anchorDayMs: energyImport?.anchorDayMs,
  });

  if (merged.kWh === 0 && merged.incomplete) {
    throw new Error(
      `อุปกรณ์ ${deviceId} ไม่มีข้อมูลครอบคลุมช่วงรอบ — อัปโหลด XLSX หรือตรวจว่ามิเตอร์ออนไลน์`,
    );
  }

  return {
    kWh: merged.kWh,
    samples: merged.apiSamples + merged.importSamples,
    source: merged.source,
    incomplete: merged.incomplete,
    coveredFromMs: merged.coveredFromMs,
  };
}

export async function aggregateEnergy(
  deviceIds: string[],
  startAt: number,
  endAt: number,
  options?: { delayMs?: number; asOfMs?: number },
): Promise<{
  perDevice: DeviceEnergyResult[];
  totalKWh: number;
  incomplete: boolean;
  coveredFromMs: number;
}> {
  const delayMs = options?.delayMs ?? 600;
  const asOfMs = options?.asOfMs ?? Date.now();
  const apikeys = await resolveDeviceApikeys(deviceIds);
  const perDevice: DeviceEnergyResult[] = [];

  for (let i = 0; i < deviceIds.length; i += 1) {
    const deviceId = deviceIds[i]!;
    if (i > 0) await new Promise((r) => setTimeout(r, delayMs));
    const { kWh, samples, source, incomplete, coveredFromMs } = await fetchDeviceEnergyKwh(
      deviceId,
      startAt,
      endAt,
      asOfMs,
      apikeys[deviceId],
    );
    perDevice.push({
      deviceId,
      kWh,
      rawDays: samples,
      prorated: true,
      source,
      incomplete,
      coveredFromMs,
    });
  }

  const totalKWh = sumKwh(perDevice.map((d) => d.kWh));
  const incomplete = perDevice.some((d) => d.incomplete);
  const coveredFromMs = perDevice.reduce((max, d) => Math.max(max, d.coveredFromMs), startAt);
  return { perDevice, totalKWh, incomplete, coveredFromMs };
}
