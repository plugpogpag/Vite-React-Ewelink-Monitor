import { describe, expect, it } from 'vitest';
import { defaultBillingProfile } from '@/billing/store';
import type { BillingCycle, BillingReport } from '@/billing/types';
import { buildBillingSummaryLines, incompleteNote, preliminaryLabel } from './billingSummaryUtils';

describe('buildBillingSummaryLines', () => {
  const cycle: BillingCycle = {
    id: 'cycle-1',
    startAt: Date.parse('2026-01-19T08:40:00.000Z'),
    endAt: Date.parse('2026-02-19T08:30:00.000Z'),
    status: 'pending',
  };

  const profile = {
    ...defaultBillingProfile(),
    deviceIds: ['dev-a', 'dev-b'],
  };

  it('formats pending cycle without report', () => {
    const result = buildBillingSummaryLines(profile, cycle, undefined, {});

    expect(result.line).toContain('สถานะ กำลังใช้งาน');
    expect(result.line).toContain('อุปกรณ์ 2 เครื่อง');
    expect(result.ftLine).toContain('ยังไม่มีค่า');
    expect(buildBillingSummaryLines(profile, cycle, undefined, { '2026-02': { '1.1': 0.16 } }).ftLine).toContain('0.16 บาท/หน่วย');
  });

  it('shows locked Ft month when mode is fixed', () => {
    const fixed = {
      ...profile,
      ftMonthMode: 'fixed' as const,
      ftMonthKey: '2026-03',
    };
    const result = buildBillingSummaryLines(fixed, cycle, undefined, {});
    expect(result.ftLine).toContain('ล็อกเดือน');
    expect(result.ftLine).toContain('มี.ค. 2569');
  });

  it('formats completed report totals', () => {
    const report: BillingReport = {
      cycleId: cycle.id,
      tariffId: profile.tariffId,
      ftMonthKey: '2026-02',
      ftBahtPerKwh: 0.3972,
      ftSource: 'auto',
      totalKWh: 123.45,
      perDevice: [],
      breakdown: {
        tariffId: profile.tariffId,
        kWh: 123.45,
        ftBahtPerKwh: 0.3972,
        energyLines: [],
        energySubtotal: 400,
        serviceCharge: 0,
        demandCharge: 0,
        baseTotal: 400,
        ftCharge: 49,
        vat: 31.43,
        grandTotal: 480.43,
      },
      createdAt: Date.now(),
    };

    const result = buildBillingSummaryLines(profile, cycle, report, {});

    expect(result.line).toContain('123.45 หน่วย');
    expect(result.line).toContain('480.43 บาท');
    expect(result.ftLine).toContain('0.40');
    expect(result.ftLine).toContain('auto');
  });
});

describe('report notes', () => {
  const report = { energyIncomplete: true, energyCoveredFromMs: 200 } as BillingReport;

  it('blames the start of the cycle only when the start is missing', () => {
    expect(incompleteNote(report, 100)).toContain('มีข้อมูลตั้งแต่');
    expect(incompleteNote(report, 200)).toBe('ข้อมูลหน่วยขาดบางชั่วโมง');
    expect(incompleteNote({ ...report, energyIncomplete: undefined }, 100)).toBe('');
  });

  it('labels only reports made before the cycle ended', () => {
    expect(preliminaryLabel(report)).toBe('');
    expect(preliminaryLabel({ ...report, asOfMs: 300 })).toContain('ยอดชั่วคราวถึง');
  });
});
