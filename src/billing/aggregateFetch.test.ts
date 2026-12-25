import { beforeEach, expect, it, vi } from 'vitest';
import { requestHoursKwh, resolveDeviceThings } from '@/utils/api';
import { aggregateEnergy } from './aggregate';
import { bangkokMs } from './cycle';
import { getEnergyImportForDevice } from './energyImportStore';
import { supportsHourlyKwh } from './hourlySupport';

vi.mock('@/utils/api', () => ({
  fetchDeviceStatus: vi.fn(),
  requestHoursKwh: vi.fn(),
  resolveDeviceThings: vi.fn(),
}));
vi.mock('./energyImportStore', async (original) => ({
  ...(await original<typeof import('./energyImportStore')>()),
  getEnergyImportForDevice: vi.fn(),
}));

const startAt = bangkokMs(2026, 12, 20, 10, 0);
const endAt = bangkokMs(2026, 12, 20, 11, 0);

function deviceIs(hourly: boolean) {
  vi.mocked(resolveDeviceThings).mockResolvedValue(new Map([['d', { apikey: 'k', name: 'd', hourly }]]));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requestHoursKwh).mockRejectedValue(new Error('timeout'));
  vi.mocked(getEnergyImportForDevice).mockResolvedValue({
    points: [{ startMs: startAt, kwh: 2 }],
    anchorDayMs: 0,
    uploadedAt: endAt,
  } as never);
});

it('bills a plug without hourly history from its import, without asking the cloud', async () => {
  deviceIs(false);
  const { totalKWh, perDevice } = await aggregateEnergy(['d'], startAt, endAt);
  expect(totalKWh).toBe(2);
  expect(perDevice[0]!.awaitingImport).toBe(false);
  expect(requestHoursKwh).not.toHaveBeenCalled();
});

it('waits for a newer file when the import was made before the period ended', async () => {
  deviceIs(false);
  vi.mocked(getEnergyImportForDevice).mockResolvedValue({
    points: [{ startMs: startAt, kwh: 0 }],
    anchorDayMs: 0,
    uploadedAt: endAt - 1,
  } as never);
  const [plug] = (await aggregateEnergy(['d'], startAt, endAt)).perDevice;
  expect(plug!.awaitingImport).toBe(true);
  expect(plug!.coveredToMs).toBe(endAt - 1);
});

it('still asks the cloud for a meter with hourly history', async () => {
  deviceIs(true);
  await aggregateEnergy(['d'], startAt, endAt);
  expect(requestHoursKwh).toHaveBeenCalledOnce();
});

it('asks for an import when a plug has none', async () => {
  deviceIs(false);
  vi.mocked(getEnergyImportForDevice).mockResolvedValue(null as never);
  await expect(aggregateEnergy(['d'], startAt, endAt)).rejects.toThrow('ลองอัปโหลดไฟล์ export');
});

it('knows which models have hourly history', () => {
  expect(supportsHourlyKwh({ productModel: 'POWCT' })).toBe(true);
  expect(supportsHourlyKwh({ productModel: 'S61STPB', params: { dayKwh: 1 } })).toBe(false);
});
