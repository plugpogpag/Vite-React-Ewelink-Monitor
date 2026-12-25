import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { message } from 'antd';
import { renderWithProviders } from '@/test/render';
import { saveSubMeterRules } from '@/billing/subMeters';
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
  default: ({ deviceIds, totalIds }: { deviceIds: string[]; totalIds: string[] }) => (
    <div data-testid="chart">{`${deviceIds.join(',')} total ${totalIds.join(',')}`}</div>
  ),
}));
vi.mock('@/hooks/useAuthQuery', () => ({
  useAuthStatusQuery: () => ({ data: { authenticated: true } }),
  useFamiliesQuery: () => ({ data: [{ id: 'fam' }] }),
}));
vi.mock('@/hooks/useDevicesQuery', () => {
  const data = ['floor', 'plug', 'other'].map((id) => ({ itemData: { deviceid: id, name: id } }));
  return { useDevicesQuery: () => ({ data }) };
});
vi.mock('./DeviceSelector', () => ({ isEnergyMeterDevice: () => true }));
vi.mock('@/billing/subMeters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/billing/subMeters')>()),
  saveSubMeterRules: vi.fn(async () => undefined),
  loadSubMeterRules: async () => [{ id: 'p', name: 'net', mainId: 'floor', subIds: ['plug'] }],
}));
vi.mock('@/hooks/useHoursKwhHistoryQuery', async () => {
  const { useMutation } = await import('@tanstack/react-query');
  const HOUR_MS = 60 * 60 * 1000;
  const startMs = Math.floor(Date.now() / HOUR_MS) * HOUR_MS - HOUR_MS;
  const row = (consumption: number) => ({ key: 'k', startMs, date: '', time: '', consumption });
  const kwh: Record<string, number> = { floor: 5, plug: 1.5, other: 2 };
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

afterEach(async () => {
  cleanup();
  // ข้อความแจ้งเตือนของ antd อยู่นอก tree ของเทสต์ — ปิดให้จบก่อน jsdom ถูกถอด
  await act(async () => {
    message.destroy();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
});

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

it('shows the full reading of a meter that has subs', async () => {
  expect(await selectAndFetch(['floor'])).toHaveTextContent(/^floor total floor$/);
  expect(screen.getAllByText(/^5\.00?$/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/^3\.50?$/)).toBeNull();
});

it('shows the netted reading through the named profile only', async () => {
  expect(await selectAndFetch(['net'])).toHaveTextContent(/^p total p$/);
  expect(screen.getAllByRole('columnheader', { name: 'net' }).length).toBeGreaterThan(0);
  expect(screen.queryByRole('columnheader', { name: 'plug' })).toBeNull();
  expect(screen.getAllByText(/^3\.50?$/).length).toBeGreaterThan(0);
});

it('does not count a sub twice in the total', async () => {
  expect(await selectAndFetch(['floor', 'plug', 'other'])).toHaveTextContent(/total floor,other$/);
  // 5 (รวม plug อยู่แล้ว) + 2
  expect(screen.getAllByText(/^7\.00?$/).length).toBeGreaterThan(0);
  expect(screen.getByText(/ยอดรวมไม่นับ plug/)).toBeInTheDocument();
});

it('saves a typed profile name', async () => {
  renderWithProviders(<DailyKwhPanel />);
  const input = await screen.findByRole('textbox', { name: 'ชื่อโปรไฟล์' });
  fireEvent.change(input, { target: { value: ' ใหม่ ' } });
  fireEvent.blur(input);
  await vi.waitFor(() =>
    expect(saveSubMeterRules).toHaveBeenCalledWith(
      [{ id: 'p', name: 'ใหม่', mainId: 'floor', subIds: ['plug'] }],
      expect.anything(),
    ),
  );
});

it('warns about the bill before deleting a profile', async () => {
  renderWithProviders(<DailyKwhPanel />);
  fireEvent.click(await screen.findByRole('button', { name: 'ลบ' }));
  expect(await screen.findByText(/บิลจะนับหน่วยที่ซ้อนกันซ้ำ/)).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'ชื่อโปรไฟล์' })).toBeInTheDocument();

  const buttons = screen.getAllByRole('button', { name: 'ลบ' });
  fireEvent.click(buttons[buttons.length - 1]!);
  await vi.waitFor(() => expect(screen.queryByRole('textbox', { name: 'ชื่อโปรไฟล์' })).toBeNull());
  expect(saveSubMeterRules).toHaveBeenLastCalledWith([], expect.anything());
});
