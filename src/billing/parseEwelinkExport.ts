import * as XLSX from 'xlsx';
import { bangkokMs } from './cycle';
import { roundKwh } from './money';

const HOUR_MS = 60 * 60 * 1000;

export type ExportHourPoint = {
  startMs: number;
  kwh: number;
};

export type ParsedEwelinkExport = {
  points: ExportHourPoint[];
  /** Inclusive calendar bounds detected in the file (Bangkok day start ms). */
  oldestDayMs: number;
  newestDayMs: number;
};

type ColumnMap = {
  date: number;
  time: number;
  consumption: number;
};

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\(.*?\)/g, '');
}

function findHeaderRow(rows: unknown[][]): { headerIndex: number; columns: ColumnMap } | null {
  for (let i = 0; i < Math.min(rows.length, 20); i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    let date = -1;
    let time = -1;
    let consumption = -1;

    for (let c = 0; c < row.length; c += 1) {
      const h = normalizeHeader(row[c]);
      if (!h) continue;
      if (date < 0 && (h === 'date' || h === 'วันที่' || h === 'day')) date = c;
      if (time < 0 && (h === 'time' || h === 'ช่วงเวลา' || h === 'hour')) time = c;
      if (
        consumption < 0 &&
        (h.includes('consumption') || h.includes('kwh') || h === 'หน่วย' || h.includes('energy'))
      ) {
        consumption = c;
      }
    }

    if (date >= 0 && consumption >= 0) {
      return { headerIndex: i, columns: { date, time, consumption } };
    }
  }
  return null;
}

function parseYmdFromDate(value: unknown): { y: number; m: number; d: number } | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const shifted = new Date(value.getTime() + 7 * 60 * 60 * 1000);
    return {
      y: shifted.getUTCFullYear(),
      m: shifted.getUTCMonth() + 1,
      d: shifted.getUTCDate(),
    };
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return { y: parsed.y, m: parsed.m, d: parsed.d };
  }

  const text = String(value ?? '').trim();
  if (!text) return null;

  const slash = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (slash) {
    return { y: Number(slash[1]), m: Number(slash[2]), d: Number(slash[3]) };
  }

  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    return { y: Number(dmy[3]), m: Number(dmy[2]), d: Number(dmy[1]) };
  }

  return null;
}

function parseHourFromTime(value: unknown): number | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const range = text.match(/^(\d{1,2}):\d{2}/);
  if (range) return Number(range[1]);
  const single = text.match(/^(\d{1,2})$/);
  if (single) return Number(single[1]);
  return null;
}

function parseKwh(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return roundKwh(value);
  const text = String(value ?? '')
    .trim()
    .replace(/,/g, '');
  if (!text) return null;
  const n = Number.parseFloat(text);
  return Number.isFinite(n) ? roundKwh(n) : null;
}

function isSubtotalRow(row: unknown[]): boolean {
  const joined = row.map((c) => String(c ?? '').toLowerCase()).join(' ');
  return (
    joined.includes('subtotal') ||
    joined.includes('total') ||
    joined.includes('รวม') ||
    joined.includes('month')
  );
}

/** Parse hourly rows from a sheet matrix (header row + data). */
export function parseEwelinkExportRows(rows: unknown[][]): ParsedEwelinkExport {
  const header = findHeaderRow(rows);
  if (!header) {
    throw new Error('ไม่พบหัวตาราง date / consumption — ตรวจว่าเป็นไฟล์ export จาก eWeLink Web');
  }

  const { headerIndex, columns } = header;
  const points: ExportHourPoint[] = [];

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row) || isSubtotalRow(row)) continue;

    const ymd = parseYmdFromDate(row[columns.date]);
    const kwh = parseKwh(row[columns.consumption]);
    if (!ymd || kwh == null) continue;

    let hour = 0;
    if (columns.time >= 0) {
      const parsedHour = parseHourFromTime(row[columns.time]);
      if (parsedHour == null) continue;
      hour = parsedHour;
    }

    const startMs = bangkokMs(ymd.y, ymd.m, ymd.d, hour, 0);
    points.push({ startMs, kwh });
  }

  if (points.length === 0) {
    throw new Error('ไม่พบแถวข้อมูลหน่วยในไฟล์ — ตรวจรูปแบบ date / time / consumption');
  }

  points.sort((a, b) => a.startMs - b.startMs);

  const dayMs = (ms: number) => {
    const d = new Date(ms + 7 * 60 * 60 * 1000);
    return bangkokMs(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0);
  };

  const oldestDayMs = dayMs(points[0]!.startMs);
  const newestDayMs = dayMs(points[points.length - 1]!.startMs);

  return {
    points,
    oldestDayMs,
    newestDayMs,
  };
}

export function parseEwelinkExportBuffer(buffer: ArrayBuffer, fileName: string): ParsedEwelinkExport {
  // CSV: เก็บเป็นข้อความตามไฟล์ ไม่งั้น xlsx แปลงวันที่เป็น m/d/yy แล้วอ่านกลับไม่ได้
  const isCsv = fileName.toLowerCase().endsWith('.csv');
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true, raw: isCsv, codepage: 65001 });
  const sheet = wb.Sheets[wb.SheetNames[0]!];
  if (!sheet) {
    throw new Error('ไฟล์ไม่มีชีตข้อมูล');
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
    dateNF: 'yyyy/mm/dd',
  });
  return parseEwelinkExportRows(rows);
}

export function filterPointsFromAnchor(
  points: ExportHourPoint[],
  anchorDayMs: number,
): ExportHourPoint[] {
  return points.filter((p) => p.startMs >= anchorDayMs);
}

export function pointsToHourMap(points: ExportHourPoint[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const p of points) {
    const hourStart = Math.floor(p.startMs / HOUR_MS) * HOUR_MS;
    map.set(hourStart, p.kwh);
  }
  return map;
}
