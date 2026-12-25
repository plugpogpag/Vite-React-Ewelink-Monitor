import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render';
import DailyKwhPanel from './DailyKwhPanel';

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

vi.stubGlobal('matchMedia', () => ({
  matches: false,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
}));

vi.mock('./EnergyHistoryChart', () => ({
  default: ({ deviceIds }: { deviceIds: string[] }) => <div data-testid="chart">{deviceIds.join(',')}</div>,
}));
vi.mock('@/hooks/useAuthQuery', () => ({
  useAuthStatusQuery: () => ({ data: { authenticated: true } }),
  useFamiliesQuery: () => ({ data: [{ id: 'fam' }] }),
}));
vi.mock('@/hooks/useDevicesQuery', () => {
  const data = ['floor', 'plug'].map((id) => ({ itemData: { deviceid: id, name: id } }));
  return { useDevicesQuery: () => ({ data }) };
});
vi.mock('./DeviceSelector', () => ({ isEnergyMeterDevice: () => true }));
vi.mock('@/billing/subMeters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/billing/subMeters')>()),
  loadSubMeterRules: async () => [{ mainId: 'floor', subIds: ['plug'] }],
}));
vi.mock('@/hooks/useHoursKwhHistoryQuery', async () => {
  const { useMutation } = await import('@tanstack/react-query');
  const HOUR_MS = 60 * 60 * 1000;
  const startMs = Math.floor(Date.now() / HOUR_MS) * HOUR_MS - HOUR_MS;
  const row = (consumption: number) => ({ key: 'k', startMs, date: '', time: '', consumption });
  const kwh: Record<string, number> = { floor: 5, plug: 1.5 };
  return {
    useHoursKwhHistoryMutation: () =>
      useMutation({
        mutationFn: async ({ meters }: { meters: { id: string }[] }) => ({
          series: meters.map((m) => ({ deviceId: m.id, rows: [row(kwh[m.id]!)] })),
          fetchedAt: Date.now(),
          warnings: [],
        }),
      }),
  };
});

afterEach(cleanup);

async function selectAndFetch(names: string[]) {
  renderWithProviders(<DailyKwhPanel />);
  await screen.findByText('ลบ');
  const boxes = screen.getAllByRole('combobox');
  const meterBox = boxes[boxes.length - 1]!;
  fireEvent.mouseDown(meterBox);
  for (const name of names) {
    const options = await screen.findAllByText(name, { selector: '.ant-select-item-option-content' });
    fireEvent.click(options[options.length - 1]!);
  }
  fireEvent.click(screen.getByRole('button', { name: /ดึงข้อมูล/ }));
  return screen.findByTestId('chart');
}

it('hides an unselected sub meter but still nets it out of the main', async () => {
  expect(await selectAndFetch(['floor'])).toHaveTextContent(/^floor$/);
  expect(screen.queryByRole('columnheader', { name: 'plug' })).toBeNull();
  expect(screen.getAllByText(/^3\.50?/).length).toBeGreaterThan(0);
  expect(screen.getByText('ดึงข้อมูล 1 มิเตอร์แล้ว')).toBeInTheDocument();
});

it('shows the sub meter when it is selected', async () => {
  expect(await selectAndFetch(['floor', 'plug'])).toHaveTextContent(/^floor,plug$/);
  expect(screen.getAllByRole('columnheader', { name: 'plug' }).length).toBeGreaterThan(0);
});
