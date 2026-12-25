import type { ExportHourPoint } from './parseEwelinkExport';

export const IMPORTS_KEY = 'billing_energy_imports';
const HOUR_MS = 60 * 60 * 1000;

export type EnergyImport = {
  id: string;
  deviceId: string;
  /** Device display name at upload time. */
  deviceName: string;
  fileName: string;
  uploadedAt: number;
  /** First calendar day (00:00 Bangkok) to use from this file (inclusive). */
  anchorDayMs: number;
  oldestDayMs: number;
  newestDayMs: number;
  points: ExportHourPoint[];
};

/**
 * ไฟล์มีข้อมูลจริงถึงเวลาไหน — ไฟล์ของปลั๊ก S61 ใส่ชั่วโมงที่ยังมาไม่ถึงของวันนั้นมาเป็น 0
 * จึงนับไม่เกินเวลาที่นำเข้า
 */
export function importCoveredTo(energyImport: EnergyImport): number {
  const last = energyImport.points.at(-1);
  return last ? Math.min(last.startMs + HOUR_MS, energyImport.uploadedAt) : 0;
}

export async function listEnergyImports(): Promise<EnergyImport[]> {
  const result = await chrome.storage.local.get(IMPORTS_KEY);
  const list = (result[IMPORTS_KEY] as EnergyImport[] | undefined) ?? [];
  return [...list].sort((a, b) => b.uploadedAt - a.uploadedAt);
}

export async function getEnergyImportForDevice(
  deviceId: string,
): Promise<EnergyImport | null> {
  const list = await listEnergyImports();
  return list.find((i) => i.deviceId === deviceId) ?? null;
}

export async function saveEnergyImport(record: EnergyImport): Promise<void> {
  const list = await listEnergyImports();
  const next = list.filter((i) => i.deviceId !== record.deviceId);
  next.push(record);
  await chrome.storage.local.set({ [IMPORTS_KEY]: next });
}

export async function deleteEnergyImport(id: string): Promise<void> {
  const list = await listEnergyImports();
  await chrome.storage.local.set({
    [IMPORTS_KEY]: list.filter((i) => i.id !== id),
  });
}

export function newEnergyImportId(): string {
  return `import-${Date.now()}`;
}
