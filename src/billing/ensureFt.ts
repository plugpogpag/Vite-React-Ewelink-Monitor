import { fetchMeaFt } from './fetchMeaFt';
import {
  applyFtTableSnapshot,
  getFtForTariff,
  getFtTableSnapshot,
  isFtHydrated,
  setFtSource,
  upsertFtMonth,
  type FtLookup,
  type FtSource,
  type FtTable,
} from './ft';
import type { BillingProfile, TariffId } from './types';
import { currentFtMonthKey } from './types';

const FT_TABLE_KEY = 'billing_ft_table';
const FT_META_KEY = 'billing_ft_meta';

type FtMeta = {
  monthSource: Record<string, FtSource>;
  updatedAt: number;
};

async function loadFtFromStorage(): Promise<void> {
  if (isFtHydrated() || typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const result = await chrome.storage.local.get([FT_TABLE_KEY, FT_META_KEY]);
  const table = result[FT_TABLE_KEY] as FtTable | undefined;
  const meta = result[FT_META_KEY] as FtMeta | undefined;
  if (table && Object.keys(table).length > 0) {
    const anySource = Object.values(meta?.monthSource ?? {})[0] ?? 'auto';
    applyFtTableSnapshot(table, anySource);
  } else {
    applyFtTableSnapshot(getFtTableSnapshot(), 'seed');
  }
}

/** ค่า Ft ที่บันทึกไว้ สำหรับแสดงผล — แต่ละหน้ามีหน่วยความจำของตัวเอง จึงต้องอ่านจาก storage */
export async function readStoredFtTable(): Promise<FtTable> {
  const result = await chrome.storage.local.get(FT_TABLE_KEY);
  return (result[FT_TABLE_KEY] as FtTable | undefined) ?? getFtTableSnapshot();
}

async function persistFt(monthKey: string, source: FtSource): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const result = await chrome.storage.local.get(FT_META_KEY);
  const prev = (result[FT_META_KEY] as FtMeta | undefined) ?? { monthSource: {}, updatedAt: 0 };
  const meta: FtMeta = {
    monthSource: { ...prev.monthSource, [monthKey]: source },
    updatedAt: Date.now(),
  };
  await chrome.storage.local.set({
    [FT_TABLE_KEY]: getFtTableSnapshot(),
    [FT_META_KEY]: meta,
  });
}

/**
 * Resolve Ft for a tariff + month.
 * Priority: profile manual → fetch กฟน. → cache/seed.
 */
export async function ensureFtForMonth(
  monthKey: string,
  tariffId: TariffId,
  profile?: Pick<BillingProfile, 'ftManualBahtPerKwh'>,
): Promise<FtLookup> {
  await loadFtFromStorage();

  if (profile?.ftManualBahtPerKwh != null) {
    upsertFtMonth(monthKey, { [tariffId]: profile.ftManualBahtPerKwh }, 'manual');
    setFtSource('manual');
    await persistFt(monthKey, 'manual');
    return {
      bahtPerKwh: profile.ftManualBahtPerKwh,
      monthKey,
      tariffId,
      source: 'manual',
    };
  }

  try {
    const rates = await fetchMeaFt(monthKey);
    upsertFtMonth(monthKey, rates, 'auto');
    setFtSource('auto');
    await persistFt(monthKey, 'auto');
    const rate = rates[tariffId];
    if (rate == null) {
      throw new Error(`ไม่มี Ft สำหรับประเภท ${tariffId} ในเดือน ${monthKey}`);
    }
    return { bahtPerKwh: rate, monthKey, tariffId, source: 'auto' };
  } catch (err) {
    const cached = getFtForTariff(tariffId, monthKey);
    if (cached) return cached;
    throw err instanceof Error
      ? err
      : new Error('ดึง Ft จาก กฟน. ไม่สำเร็จ และไม่มีค่าในแคช');
  }
}

/** Refresh Ft for “today’s” Bangkok month (and optionally an extra month). */
export async function refreshFtAuto(extraMonthKeys: string[] = []): Promise<string[]> {
  await loadFtFromStorage();
  const keys = [...new Set([currentFtMonthKey(), ...extraMonthKeys])];
  const ok: string[] = [];
  for (const key of keys) {
    try {
      const rates = await fetchMeaFt(key);
      upsertFtMonth(key, rates, 'auto');
      setFtSource('auto');
      await persistFt(key, 'auto');
      ok.push(key);
    } catch (err) {
      console.warn('[billing] Ft auto refresh failed', key, err);
    }
  }
  return ok;
}
