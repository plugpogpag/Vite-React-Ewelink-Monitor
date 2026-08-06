import { describe, expect, it } from 'vitest';
import { calculateBill } from './calculator';
import { roundBaht } from './money';
import { getFtForTariff, __resetFtTableForTests } from './ft';

describe('calculateBill type 1.1', () => {
  it('calculates progressive for 120 kWh', () => {
    const bill = calculateBill({
      tariffId: '1.1',
      kWh: 120,
      ftBahtPerKwh: 0.2,
    });
    expect(bill.energyLines.length).toBeGreaterThan(3);
    expect(bill.serviceCharge).toBe(8.19);
    expect(bill.energyLines.reduce((s, l) => s + l.kWh, 0)).toBe(120);
    expect(bill.ftCharge).toBe(roundBaht(120 * 0.2));
    expect(bill.vat).toBe(roundBaht((bill.baseTotal + bill.ftCharge) * 0.07));
    expect(bill.grandTotal).toBe(roundBaht(bill.baseTotal + bill.ftCharge + bill.vat));
  });
});

describe('calculateBill fractional kWh', () => {
  it('energy line kWh sums to input kWh', () => {
    const kWh = 120.4567;
    const bill = calculateBill({ tariffId: '1.1', kWh, ftBahtPerKwh: 0.2 });
    const lineSum = bill.energyLines.reduce((s, l) => s + l.kWh, 0);
    expect(lineSum).toBeCloseTo(kWh, 10);
  });
});

describe('calculateBill type 1.2', () => {
  it('uses 1.2 blocks and service charge', () => {
    const bill = calculateBill({ tariffId: '1.2', kWh: 200, ftBahtPerKwh: 0.1 });
    expect(bill.serviceCharge).toBe(24.62);
    expect(bill.energyLines[0]?.kWh).toBe(150);
    expect(bill.energyLines[1]?.kWh).toBe(50);
  });
});

describe('calculateBill type 2.1.2', () => {
  it('uses small-business LV progressive', () => {
    const bill = calculateBill({ tariffId: '2.1.2', kWh: 200, ftBahtPerKwh: 0.1623 });
    expect(bill.serviceCharge).toBe(33.29);
    expect(bill.energyLines[0]?.kWh).toBe(150);
    expect(bill.energyLines[1]?.kWh).toBe(50);
  });
});

describe('calculateBill type 3.1.3 with demand', () => {
  it('adds demand charge', () => {
    const bill = calculateBill({
      tariffId: '3.1.3',
      kWh: 1000,
      ftBahtPerKwh: 0.1623,
      demandKw: 40,
    });
    expect(bill.serviceCharge).toBe(312.24);
    expect(bill.demandCharge).toBe(roundBaht(40 * 221.5));
    expect(bill.energySubtotal).toBe(roundBaht(1000 * 3.1751));
  });
});

describe('calculateBill type 8', () => {
  it('uses flat temporary rate', () => {
    const bill = calculateBill({ tariffId: '8', kWh: 50, ftBahtPerKwh: 0.1623 });
    expect(bill.serviceCharge).toBe(0);
    expect(bill.energySubtotal).toBe(roundBaht(50 * 6.8025));
  });
});

describe('getFtForTariff', () => {
  it('returns seeded Ft for selected tariff', () => {
    __resetFtTableForTests();
    const ft = getFtForTariff('1.1', '2026-07');
    expect(ft?.bahtPerKwh).toBe(0.16);
    expect(ft?.tariffId).toBe('1.1');
  });
});
