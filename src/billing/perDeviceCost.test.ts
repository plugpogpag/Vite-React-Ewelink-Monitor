import { describe, expect, it } from 'vitest';
import { calculateBill } from './calculator';
import { allocatePerDeviceCosts } from './perDeviceCost';

describe('allocatePerDeviceCosts', () => {
  it('splits grand total by kWh share', () => {
    const breakdown = calculateBill({ tariffId: '2.1.2', kWh: 100, ftBahtPerKwh: 0.2 });
    const rows = allocatePerDeviceCosts(
      [
        { deviceId: 'a', kWh: 60 },
        { deviceId: 'b', kWh: 40 },
      ],
      breakdown,
    );
    const sum = rows.reduce((s, r) => s + r.amountBaht, 0);
    expect(sum).toBe(breakdown.grandTotal);
    expect(rows[0]!.amountBaht).toBeGreaterThan(rows[1]!.amountBaht);
  });

  it('assigns full total to a single device', () => {
    const breakdown = calculateBill({ tariffId: '2.1.2', kWh: 50, ftBahtPerKwh: 0.1 });
    const rows = allocatePerDeviceCosts([{ deviceId: 'only', kWh: 50 }], breakdown);
    expect(rows).toEqual([{ deviceId: 'only', kWh: 50, amountBaht: breakdown.grandTotal }]);
  });

  it('returns zero amounts when total kWh is zero', () => {
    const breakdown = calculateBill({ tariffId: '2.1.2', kWh: 0, ftBahtPerKwh: 0.2 });
    const rows = allocatePerDeviceCosts(
      [
        { deviceId: 'a', kWh: 0 },
        { deviceId: 'b', kWh: 0 },
      ],
      breakdown,
    );
    expect(rows.every((r) => r.amountBaht === 0)).toBe(true);
  });
});
