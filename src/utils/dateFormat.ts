import dayjs from '@/theme/dayjs';

const BANGKOK_OFFSET_MIN = 7 * 60;

/** Epoch ms → dayjs ในโซน Asia/Bangkok (สำหรับแสดงผลเท่านั้น) */
export function bangkokDayjs(ms: number) {
  return dayjs(ms).utcOffset(BANGKOK_OFFSET_MIN);
}

/** `D MMM BBBB HH:mm:ss` — รอบบิลครึ่งเปิด 17:00 (ชั่วโมง 17:00-18:00 ถึง 16:00-17:00) */
export function formatBangkokDateTime(ms: number): string {
  return bangkokDayjs(ms).format('D MMM BBBB HH:mm:ss');
}

export function formatBangkokRange(startAt: number, endAt: number): string {
  return `${formatBangkokDateTime(startAt)} → ${formatBangkokDateTime(endAt)}`;
}

/**
 * `YYYY-MM` (เก็บภายในเป็น ค.ศ.) → `MMM BBBB` เช่น มิ.ย. 2569
 * ใช้ token BBBB ของ dayjs buddhistEra — ไม่บวก 256 เอง
 */
export function formatMonthKeyBE(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  return dayjs(`${m[1]}-${m[2]}-01T12:00:00+07:00`).format('MMM BBBB');
}

/** `YYYY-MM` → `MMMM BBBB` เช่น มิถุนายน 2569 */
export function formatMonthKeyLongBE(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  return dayjs(`${m[1]}-${m[2]}-01T12:00:00+07:00`).format('MMMM BBBB');
}
