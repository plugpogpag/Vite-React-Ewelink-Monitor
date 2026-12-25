import { describe, expect, it } from 'vitest';
import { defaultBillingProfile } from '@/billing/store';
import type { BillingCycle } from '@/billing/types';
import { computeFtLabel } from './billingSettingsUtils';

describe('computeFtLabel', () => {
  const cycle: BillingCycle = {
    id: 'cycle-1',
    startAt: Date.parse('2026-01-19T08:40:00.000Z'),
    endAt: Date.parse('2026-02-19T08:30:00.000Z'),
    status: 'pending',
  };

  it('shows manual Ft when ftManualBahtPerKwh is set', () => {
    const profile = {
      ...defaultBillingProfile(),
      ftManualBahtPerKwh: 0.3972,
    };

    expect(computeFtLabel(profile, cycle, {})).toBe('0.40 บาท/หน่วย (มือ)');
  });

  it('shows missing Ft message when no cached Ft exists', () => {
    const profile = defaultBillingProfile();

    expect(computeFtLabel(profile, cycle, {})).toBe('ยังไม่มีค่า Ft');
  });

  it('shows the stored rate of the month the cycle ends in', () => {
    expect(computeFtLabel(defaultBillingProfile(), cycle, { '2026-02': { '1.1': 0.16 } })).toBe(
      '0.16 บาท/หน่วย · เดือน ก.พ. 2569',
    );
  });
});
