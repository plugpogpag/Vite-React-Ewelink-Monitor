import type { TariffId } from './types';
import { satangToBaht } from './money';

/** MEA calculator returns Ft in satang/kWh as strings. */
export type MeaFtRaw = Record<string, string>;

/** Map MEA AJAX keys → our non-TOU TariffId (skip TOU / TOD keys). */
export const MEA_FT_KEY_BY_TARIFF: Record<TariffId, string> = {
  '1.1': 't1s1Ft',
  '1.2': 't1s2Ft',
  '2.1.1': 't2s1volt12to24Ft',
  '2.1.2': 't2s1voltBelow12Ft',
  '3.1.1': 't3s1volt69andOverFt',
  '3.1.2': 't3s1volt12to24Ft',
  '3.1.3': 't3s1voltBelow12Ft',
  '5.1.1': 't5s1volt69andOverFt',
  '5.1.2': 't5s1volt12to24Ft',
  '5.1.3': 't5s1voltBelow12Ft',
  '6.1.1': 't6s1volt69andOverFt',
  '6.1.2': 't6s1volt12to24Ft',
  '6.1.3': 't6s1voltBelow12Ft',
  '7.1': 't7s1Ft',
  '8': 't8Ft',
};

/** `YYYY-MM` → `MM/YYYY` for กฟน. `ft-month-select` */
export function monthKeyToMeaParam(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) throw new Error(`รูปแบบเดือน Ft ไม่ถูกต้อง: ${monthKey}`);
  return `${m[2]}/${m[1]}`;
}

export { satangToBaht } from './money';

export function parseMeaFtResponse(raw: MeaFtRaw): Partial<Record<TariffId, number>> {
  const out: Partial<Record<TariffId, number>> = {};
  for (const [tariffId, key] of Object.entries(MEA_FT_KEY_BY_TARIFF) as [TariffId, string][]) {
    const satang = raw[key];
    if (satang == null || satang === '') continue;
    out[tariffId] = satangToBaht(satang);
  }
  if (Object.keys(out).length === 0) {
    throw new Error('ตอบกลับจาก กฟน. ไม่มีค่า Ft ที่รู้จัก');
  }
  return out;
}

/**
 * Load Ft from MEA calculator AJAX (`/ft-month-select`).
 * Values are satang → converted to baht/kWh. Throws when unavailable — UI falls back to manual.
 */
export async function fetchMeaFt(monthKey: string): Promise<Partial<Record<TariffId, number>>> {
  const month = monthKeyToMeaParam(monthKey);
  const url = `https://www.mea.or.th/ft-month-select?month=${encodeURIComponent(month)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  if (!res.ok) {
    throw new Error(`ดึง Ft จาก กฟน. ไม่สำเร็จ (HTTP ${res.status})`);
  }
  const raw = (await res.json()) as MeaFtRaw;
  return parseMeaFtResponse(raw);
}
