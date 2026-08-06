import type { TariffId } from './types';

/** Ft cache: monthKey `YYYY-MM` → tariffId → baht/kWh (not satang). */
export type FtTable = Record<string, Partial<Record<TariffId, number>>>;

/** Seed Jul 2026 = 16.23 satang → 0.16 บาท/หน่วย (from กฟน. statistics May–Aug 2026). */
const SEED_JUL_2026: Partial<Record<TariffId, number>> = {
  '1.1': 0.16,
  '1.2': 0.16,
  '2.1.1': 0.16,
  '2.1.2': 0.16,
  '3.1.1': 0.16,
  '3.1.2': 0.16,
  '3.1.3': 0.16,
  '5.1.1': 0.16,
  '5.1.2': 0.16,
  '5.1.3': 0.16,
  '6.1.1': 0.16,
  '6.1.2': 0.16,
  '6.1.3': 0.16,
  '7.1': 0.16,
  '8': 0.16,
};

const memoryTable: FtTable = {
  '2026-07': { ...SEED_JUL_2026 },
};

export type FtSource = 'seed' | 'auto' | 'manual';

export type FtLookup = {
  bahtPerKwh: number;
  monthKey: string;
  tariffId: TariffId;
  source: FtSource;
};

export type FtCacheMeta = {
  /** Per monthKey: last successful auto-fetch source stamp */
  monthSource: Record<string, FtSource>;
  updatedAt: number;
};

let lastSource: FtSource = 'seed';
let hydrated = false;

export function setFtSource(source: FtSource) {
  lastSource = source;
}

export function upsertFtMonth(
  monthKey: string,
  rates: Partial<Record<TariffId, number>>,
  source: FtSource,
) {
  memoryTable[monthKey] = { ...memoryTable[monthKey], ...rates };
  lastSource = source;
}

export function getFtForTariff(tariffId: TariffId, monthKey: string): FtLookup | null {
  const rate = memoryTable[monthKey]?.[tariffId];
  if (rate == null) return null;
  return { bahtPerKwh: rate, monthKey, tariffId, source: lastSource };
}

export function getFtTableSnapshot(): FtTable {
  return structuredClone(memoryTable);
}

export function applyFtTableSnapshot(table: FtTable, source: FtSource = lastSource) {
  for (const key of Object.keys(memoryTable)) {
    delete memoryTable[key];
  }
  Object.assign(memoryTable, table);
  lastSource = source;
  hydrated = true;
}

export function isFtHydrated(): boolean {
  return hydrated;
}

/** For tests / reset */
export function __resetFtTableForTests(seed?: FtTable) {
  for (const key of Object.keys(memoryTable)) {
    delete memoryTable[key];
  }
  Object.assign(memoryTable, seed ?? { '2026-07': { ...SEED_JUL_2026 } });
  lastSource = 'seed';
  hydrated = false;
}
