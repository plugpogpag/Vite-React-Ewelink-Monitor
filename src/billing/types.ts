/**
 * MEA non-TOU tariff ids (TOU / TOD excluded).
 * Voltage suffixes: `.1` = ≥69 kV, `.2` = 12–24 kV, `.3` / bare LV = <12 kV
 * (Type 2 uses 2.1.1 MV / 2.1.2 LV to match กฟน. numbering.)
 */
export type TariffId =
  | '1.1'
  | '1.2'
  | '2.1.1'
  | '2.1.2'
  | '3.1.1'
  | '3.1.2'
  | '3.1.3'
  | '5.1.1'
  | '5.1.2'
  | '5.1.3'
  | '6.1.1'
  | '6.1.2'
  | '6.1.3'
  | '7.1'
  | '8';

export type CycleTemplate = {
  dayOfMonth: number;
  startHour: number;
  startMinute: number;
  startSecond?: number;
  endHour: number;
  endMinute: number;
  endSecond?: number;
};

export type CycleAnchor = {
  /** Calendar year of the cycle start month */
  year: number;
  /** 1–12 = January–December of cycle start */
  month: number;
};

export type BillingCycleStatus = 'pending' | 'completed' | 'failed';

export type BillingCycle = {
  id: string;
  startAt: number;
  endAt: number;
  status: BillingCycleStatus;
};

export type BillingProfile = {
  deviceIds: string[];
  tariffId: TariffId;
  /**
   * Preview / fixed Ft month (`YYYY-MM`).
   * When `ftMonthMode` is `cycle-end` (default), calculation uses the cycle end month instead.
   */
  ftMonthKey: string;
  /**
   * `cycle-end` = Ft ตามเดือนวันสิ้นรอบ (จดมิเตอร์);
   * `fixed` = ใช้ `ftMonthKey` ที่ล็อกไว้
   */
  ftMonthMode?: 'cycle-end' | 'fixed';
  template: CycleTemplate;
  /** Manual Ft override (baht/kWh) when auto fetch failed */
  ftManualBahtPerKwh?: number;
  /** Peak demand (kW) for tariffs that charge demand — manual / estimate */
  demandKwManual?: number;
};

export type BillingReport = {
  cycleId: string;
  createdAt: number;
  tariffId: TariffId;
  /** Month key actually used for Ft on this report */
  ftMonthKey: string;
  ftBahtPerKwh: number;
  ftSource: 'seed' | 'auto' | 'manual';
  /** excludes: มิเตอร์ย่อยที่หักออกจากหน่วยของเครื่องนี้แล้ว */
  perDevice: { deviceId: string; name?: string; kWh: number; source?: string; excludes?: string[] }[];
  totalKWh: number;
  breakdown: import('./calculator').BillBreakdown;
  /** ยอดชั่วคราวถึงเวลานี้ — มีค่าเมื่อรอบยังไม่ปิด */
  asOfMs?: number;
  /** คาดการณ์สิ้นรอบจากอัตราเฉลี่ย — มีเมื่อคำนวณก่อนจบรอบ และข้อมูลครบ 1 วันขึ้นไป */
  forecast?: { kWh: number; grandTotal: number };
  /**
   * รอบจบแล้วแต่รอไฟล์นำเข้า — เก็บหน่วยของทุกเครื่อง (ก่อนหักมิเตอร์ซ้อน) ไว้ใช้ตอนปิดรอบ
   * เพราะมิเตอร์จำประวัติได้แค่ ~31 วัน
   */
  waiting?: { startAt?: number; endAt: number; energy: import('./aggregate').DeviceEnergyResult[] };
  /** True when POWCT history did not fully cover [startAt, endAt). */
  energyIncomplete?: boolean;
  /** First covered instant when energyIncomplete. */
  energyCoveredFromMs?: number;
};

export const DEFAULT_CYCLE_TEMPLATE: CycleTemplate = {
  dayOfMonth: 19,
  startHour: 17,
  startMinute: 0,
  startSecond: 0,
  endHour: 17,
  endMinute: 0,
  endSecond: 0,
};

export function currentFtMonthKey(now = new Date()): string {
  const shifted = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const TARIFF_OPTIONS: { value: TariffId; label: string; needsDemand: boolean }[] = [
  { value: '1.1', label: '1.1 บ้านอยู่อาศัย (≤150 หน่วย — ก้าวหน้า)', needsDemand: false },
  { value: '1.2', label: '1.2 บ้านอยู่อาศัย (>150 หน่วย — ก้าวหน้า)', needsDemand: false },
  { value: '2.1.1', label: '2.1.1 กิจการขนาดเล็ก แรงดัน 12–24 กV', needsDemand: false },
  { value: '2.1.2', label: '2.1.2 กิจการขนาดเล็ก แรงดันต่ำกว่า 12 กV', needsDemand: false },
  { value: '3.1.1', label: '3.1.1 กิจการขนาดกลาง ≥69 กV (+ Demand)', needsDemand: true },
  { value: '3.1.2', label: '3.1.2 กิจการขนาดกลาง 12–24 กV (+ Demand)', needsDemand: true },
  { value: '3.1.3', label: '3.1.3 กิจการขนาดกลาง <12 กV (+ Demand)', needsDemand: true },
  { value: '5.1.1', label: '5.1.1 กิจการเฉพาะอย่าง ≥69 กV (+ Demand)', needsDemand: true },
  { value: '5.1.2', label: '5.1.2 กิจการเฉพาะอย่าง 12–24 กV (+ Demand)', needsDemand: true },
  { value: '5.1.3', label: '5.1.3 กิจการเฉพาะอย่าง <12 กV (+ Demand)', needsDemand: true },
  { value: '6.1.1', label: '6.1.1 องค์กรไม่คิดค่าตอบแทน ≥69 กV', needsDemand: false },
  { value: '6.1.2', label: '6.1.2 องค์กรไม่คิดค่าตอบแทน 12–24 กV', needsDemand: false },
  { value: '6.1.3', label: '6.1.3 องค์กรไม่คิดค่าตอบแทน <12 กV', needsDemand: false },
  { value: '7.1', label: '7.1 สูบน้ำเพื่อการเกษตร', needsDemand: false },
  { value: '8', label: '8 ไฟฟ้าชั่วคราว', needsDemand: false },
];

export function tariffNeedsDemand(id: TariffId): boolean {
  return TARIFF_OPTIONS.find((o) => o.value === id)?.needsDemand ?? false;
}
