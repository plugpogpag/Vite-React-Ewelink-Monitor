import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { bangkokMs } from './cycle';
import { filterPointsFromAnchor, parseEwelinkExportBuffer, parseEwelinkExportRows } from './parseEwelinkExport';
import { mergedHistoryRows, mergeHourlyAndImportKwh } from './mergeHourlyEnergy';

describe('parseEwelinkExportRows', () => {
  it('parses eWeLink-style hourly export rows', () => {
    const rows = [
      ['date', 'time', 'consumption(KWh)'],
      ['2026/07/30', '10:00-11:00', '0.11'],
      ['2026/07/30', '11:00-12:00', '0.10'],
      ['2026/07/29', '23:00-00:00', '0.51'],
    ];
    const parsed = parseEwelinkExportRows(rows);
    expect(parsed.points).toHaveLength(3);
    expect(parsed.points[0]!.startMs).toBe(bangkokMs(2026, 7, 29, 23, 0));
    expect(parsed.points[1]!.kwh).toBeCloseTo(0.11, 5);
  });

  it('skips subtotal rows', () => {
    const rows = [
      ['date', 'time', 'consumption'],
      ['2026/07/30', '10:00-11:00', '1'],
      ['Subtotal', '', '99'],
    ];
    expect(parseEwelinkExportRows(rows).points).toHaveLength(1);
  });

  it('accepts exports spanning more than 6 calendar months', () => {
    const rows = [
      ['date', 'time', 'consumption'],
      ['2026/01/01', '10:00-11:00', '1'],
      ['2026/08/01', '10:00-11:00', '2'],
    ];
    expect(parseEwelinkExportRows(rows).points).toHaveLength(2);
  });
});

describe('parseEwelinkExportBuffer', () => {
  const expected = [
    { startMs: bangkokMs(2026, 12, 5, 9, 0), kwh: 0.11 },
    { startMs: bangkokMs(2026, 12, 20, 23, 0), kwh: 1234.5 },
  ];
  const csv = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

  it.each([
    ['yyyy/mm/dd', 'date,time,consumption(KWh)\n2026/12/05,09:00-10:00,0.11\n2026/12/20,23:00-00:00,"1,234.50"\n'],
    ['BOM, CRLF, yyyy-mm-dd', '\uFEFFdate,time,consumption\r\n2026-12-05,09:00,0.11\r\n2026-12-20,23:00,1234.5\r\n'],
    ['Thai headers', 'วันที่,ช่วงเวลา,หน่วย\n2026/12/05,09:00-10:00,0.11\n2026/12/20,23:00-00:00,1234.5\n'],
    ['dd/mm/yyyy', 'date,time,consumption\n05/12/2026,09:00-10:00,0.11\n20/12/2026,23:00-00:00,1234.5\n'],
  ])('reads CSV: %s', (_name, text) => {
    expect(parseEwelinkExportBuffer(csv(text), 'Export.CSV').points).toEqual(expected);
  });

  it('still reads XLSX', () => {
    const wb = XLSX.utils.book_new();
    const rows = [
      ['date', 'time', 'consumption(KWh)'],
      ['2026/12/05', '09:00-10:00', 0.11],
      ['2026/12/20', '23:00-00:00', 1234.5],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sheet1');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    expect(parseEwelinkExportBuffer(buffer, 'a.xlsx').points).toEqual(expected);
  });
});

describe('filterPointsFromAnchor', () => {
  it('keeps hours on/after anchor day', () => {
    const anchor = bangkokMs(2026, 7, 30, 0, 0);
    const points = [
      { startMs: bangkokMs(2026, 7, 29, 23, 0), kwh: 1 },
      { startMs: bangkokMs(2026, 7, 30, 0, 0), kwh: 2 },
    ];
    expect(filterPointsFromAnchor(points, anchor)).toHaveLength(1);
  });
});

describe('mergeHourlyAndImportKwh', () => {
  it('fills gap before API buffer with import data', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 0);
    const hourly = [0.5, 0.4];
    const importPoints = [{ startMs: bangkokMs(2026, 7, 28, 10, 0), kwh: 2 }];
    const startAt = bangkokMs(2026, 7, 28, 10, 0);
    const endAt = bangkokMs(2026, 7, 30, 12, 0);
    const merged = mergeHourlyAndImportKwh({
      startAt,
      endAt,
      asOfMs: asOf,
      hourlyKwh: hourly,
      importPoints,
      anchorDayMs: bangkokMs(2026, 7, 28, 0, 0),
    });
    expect(merged.kWh).toBeGreaterThan(2);
    expect(merged.source).toBe('hours+import');
  });

  it('history rows prefer live hours and keep older import hours', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 30);
    const liveHour = bangkokMs(2026, 7, 30, 12, 0);
    const oldHour = bangkokMs(2026, 6, 1, 8, 0);
    const rows = mergedHistoryRows({
      asOfMs: asOf,
      hourlyKwh: [0.5],
      importPoints: [
        { startMs: liveHour, kwh: 9 },
        { startMs: oldHour, kwh: 1.25 },
      ],
      anchorDayMs: bangkokMs(2026, 6, 1, 0, 0),
    });
    expect(rows.find((r) => r.startMs === liveHour)?.consumption).toBe(0.5);
    expect(rows.find((r) => r.startMs === oldHour)?.consumption).toBe(1.25);
  });
});
