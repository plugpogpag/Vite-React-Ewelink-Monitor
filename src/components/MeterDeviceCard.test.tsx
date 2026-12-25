import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import DeviceCard from '@/components/DeviceCard';
import { createTestQueryClient, renderWithProviders } from '@/test/render';
import type { EwelinkDevice } from '@/utils/api';
import { sendEwelinkDeviceUpdate } from '@/utils/ewelinkRealtime';
import { lanCommand } from '@/utils/lanTransport';

vi.mock('@/utils/ewelinkRealtime', () => ({ sendEwelinkDeviceUpdate: vi.fn(async () => undefined) }));

// jsdom ไม่มี 2 ตัวนี้ที่ antd ใช้
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
})) as unknown as typeof window.matchMedia;

vi.mock('@/utils/lanTransport', () => ({ getLanSettings: async () => ({}), lanCommand: vi.fn(async () => undefined) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function meter(params: Record<string, unknown>, online = true) {
  return {
    itemData: { deviceid: 'd1', name: 'Plug', apikey: 'k', brandName: 'SONOFF', productModel: 'S61STPB', online, params: { dayKwh: 10, ...params } },
  } as unknown as EwelinkDevice;
}

function renderMeter(params: Record<string, unknown>, online = true) {
  renderWithProviders(<DeviceCard device={meter(params, online)} statusDeviceIds={[]} source="cloud" />);
}

const outlet = (state: string) => ({ switches: [{ outlet: 0, switch: state }] });

it.each([
  ['meter', 'S61STPB', 'on', 'ปิดสวิตช์', 'off'],
  ['meter', 'S61STPB', 'off', 'เปิดสวิตช์', 'on'],
  ['wall switch', 'M5-1C', 'on', 'ปิดสวิตช์', 'off'],
  ['wall switch', 'M5-1C', 'off', 'เปิดสวิตช์', 'on'],
])('asks before switching a %s (%s, %s)', async (_kind, model, from, label, to) => {
  const device = meter(outlet(from));
  device.itemData.productModel = model;
  if (model.startsWith('M5')) device.itemData.params = outlet(from);
  renderWithProviders(<DeviceCard device={device} statusDeviceIds={[]} source="cloud" />);

  fireEvent.click(screen.getByRole('switch'));
  fireEvent.click(await screen.findByRole('button', { name: 'ยกเลิก' }));
  expect(sendEwelinkDeviceUpdate).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('switch'));
  fireEvent.click(await screen.findByRole('button', { name: label }));
  await waitFor(() => expect(sendEwelinkDeviceUpdate).toHaveBeenCalledTimes(1));
  expect(sendEwelinkDeviceUpdate).toHaveBeenCalledWith({ deviceId: 'd1', deviceApikey: 'k', params: outlet(to) });
});

it('shows no switch on a meter without one, and disables it offline', () => {
  renderMeter({});
  expect(screen.queryByRole('switch')).toBeNull();
  cleanup();
  renderMeter(outlet('on'), false);
  expect(screen.getByRole('switch')).toBeDisabled();
});

function lanUi() {
  const client = createTestQueryClient();
  return (state: string) => (
    <QueryClientProvider client={client}>
      <DeviceCard
        device={meter(outlet('on'))}
        statusDeviceIds={['d1']}
        status={{ online: true, params: outlet(state) }}
        source="lan"
      />
    </QueryClientProvider>
  );
}

it('follows the device in LAN mode after a toggle, and asks again before turning off', async () => {
  const ui = lanUi();
  const { rerender } = render(ui('on'));
  fireEvent.click(screen.getByRole('switch'));
  fireEvent.click(await screen.findByRole('button', { name: 'ปิดสวิตช์' }));
  await waitFor(() => expect(lanCommand).toHaveBeenCalledWith({}, 'd1', 'switches', outlet('off')));
  await waitFor(() => expect(screen.getByRole('switch')).toBeEnabled());
  expect(screen.getByRole('switch')).not.toBeChecked();

  rerender(ui('off'));
  expect(screen.getByRole('switch')).not.toBeChecked();
  // กดปุ่มที่ตัวอุปกรณ์
  rerender(ui('on'));
  expect(screen.getByRole('switch')).toBeChecked();
  fireEvent.click(screen.getByRole('switch'));
  expect(lanCommand).toHaveBeenCalledTimes(1);
});

it('drops the question when the device changes by itself', async () => {
  const ui = lanUi();
  const { rerender } = render(ui('on'));
  fireEvent.click(screen.getByRole('switch'));
  await screen.findByRole('button', { name: 'ปิดสวิตช์' });
  rerender(ui('off'));
  rerender(ui('on'));
  await waitFor(() => expect(document.querySelector('.ant-popover')).toHaveClass('ant-zoom-big-leave'));
  expect(lanCommand).not.toHaveBeenCalled();
});

it('does not hold a command to send later when the browser is offline', async () => {
  onlineManager.setOnline(false);
  try {
    renderMeter(outlet('off'));
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(await screen.findByRole('button', { name: 'เปิดสวิตช์' }));
    await waitFor(() => expect(sendEwelinkDeviceUpdate).toHaveBeenCalledTimes(1));
  } finally {
    onlineManager.setOnline(true);
  }
});

const four = (first: string, second: string) => ({
  switches: [first, second, 'off', 'off'].map((state, i) => ({ outlet: i, switch: state })),
});

function wallSwitch(uiid: number | undefined, params: Record<string, unknown>) {
  const device = meter({});
  Object.assign(device.itemData, { productModel: 'M5', extra: uiid === undefined ? undefined : { uiid }, params });
  return device;
}

it('switches one gang of a 2-gang switch and leaves the other alone', async () => {
  renderWithProviders(<DeviceCard device={wallSwitch(161, four('off', 'on'))} statusDeviceIds={[]} source="cloud" />);
  expect(screen.getAllByRole('switch')).toHaveLength(2);
  expect(screen.getByRole('switch', { name: 'สวิตช์ Plug ช่อง 1' })).not.toBeChecked();
  const second = screen.getByRole('switch', { name: 'สวิตช์ Plug ช่อง 2' });
  expect(second).toBeChecked();

  fireEvent.click(second);
  expect(await screen.findByText(/ปิดช่อง 2\?/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'ปิดสวิตช์' }));
  await waitFor(() =>
    expect(sendEwelinkDeviceUpdate).toHaveBeenCalledWith({
      deviceId: 'd1',
      deviceApikey: 'k',
      params: { switches: [{ outlet: 1, switch: 'off' }] },
    }),
  );
});

it.each([
  ['1-gang padded to 4 by the cloud', 160, four('off', 'off'), 1],
  ['unknown model', 9999, four('off', 'off'), 1],
  ['no uiid, 2 outlets from LAN', undefined, { switches: four('off', 'off').switches.slice(0, 2) }, 2],
])('shows the real number of switches: %s', (_name, uiid, params, count) => {
  renderWithProviders(<DeviceCard device={wallSwitch(uiid, params)} statusDeviceIds={[]} source="cloud" />);
  expect(screen.getAllByRole('switch')).toHaveLength(count);
});
