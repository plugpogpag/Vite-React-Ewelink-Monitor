import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import BillingPopupSummary from '@/pages/billing/BillingPopupSummary';
import { defaultBillingProfile } from '@/billing/store';
import type { BillingCycle } from '@/billing/types';
import { renderWithProviders } from '@/test/render';

const cycle: BillingCycle = {
  id: 'cycle-1',
  startAt: Date.parse('2026-01-19T08:40:00.000Z'),
  endAt: Date.parse('2026-02-19T08:30:00.000Z'),
  status: 'pending',
};

vi.mock('@/hooks/useBillingQuery', () => ({
  useBillingProfileQuery: vi.fn(),
  useBillingCyclesQuery: vi.fn(),
  useBillingReportsQuery: vi.fn(),
  useFtTableQuery: () => ({ data: { '2026-02': { '1.1': 0.16 } }, isLoading: false }),
}));

import {
  useBillingCyclesQuery,
  useBillingProfileQuery,
  useBillingReportsQuery,
} from '@/hooks/useBillingQuery';

const mockProfileQuery = vi.mocked(useBillingProfileQuery);
const mockCyclesQuery = vi.mocked(useBillingCyclesQuery);
const mockReportsQuery = vi.mocked(useBillingReportsQuery);

function mockLoadedQueries({
  profile = defaultBillingProfile(),
  cycles = [] as BillingCycle[],
  reports = {},
}: {
  profile?: ReturnType<typeof defaultBillingProfile>;
  cycles?: BillingCycle[];
  reports?: Record<string, unknown>;
} = {}) {
  mockProfileQuery.mockReturnValue({
    data: profile,
    isLoading: false,
  } as ReturnType<typeof useBillingProfileQuery>);
  mockCyclesQuery.mockReturnValue({
    data: cycles,
    isLoading: false,
  } as unknown as ReturnType<typeof useBillingCyclesQuery>);
  mockReportsQuery.mockReturnValue({
    data: reports,
    isLoading: false,
  } as unknown as ReturnType<typeof useBillingReportsQuery>);
}

describe('BillingPopupSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state', () => {
    mockProfileQuery.mockReturnValue({ isLoading: true } as ReturnType<typeof useBillingProfileQuery>);
    mockCyclesQuery.mockReturnValue({ isLoading: true } as ReturnType<typeof useBillingCyclesQuery>);
    mockReportsQuery.mockReturnValue({ isLoading: true } as ReturnType<typeof useBillingReportsQuery>);

    renderWithProviders(<BillingPopupSummary />);

    expect(screen.getByText('กำลังโหลดสรุปบิล…')).toBeInTheDocument();
  });

  it('shows empty state when no cycles exist', () => {
    mockLoadedQueries({ cycles: [] });

    renderWithProviders(<BillingPopupSummary />);

    expect(screen.getByText('ยังไม่มีรอบบิล — ตั้งค่าที่ Options')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ตั้งค่าบิล/ })).toBeInTheDocument();
  });

  it('shows pending cycle summary', () => {
    mockLoadedQueries({
      profile: { ...defaultBillingProfile(), deviceIds: ['dev-1'] },
      cycles: [cycle],
    });

    renderWithProviders(<BillingPopupSummary />);

    expect(screen.getAllByText('สรุปรอบบิล').length).toBeGreaterThan(0);
    expect(screen.getByText(/สถานะ กำลังใช้งาน/)).toBeInTheDocument();
    expect(screen.getByText(/อุปกรณ์ 1 เครื่อง/)).toBeInTheDocument();
    expect(screen.getByText(/0\.16 บาท\/หน่วย/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ประวัติ \/ PDF/ })).toBeInTheDocument();
  });
});
