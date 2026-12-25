import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { aggregateEnergy } from './aggregate';
import { billEndedCycles, catchupPendingCycles, ensureCurrentCycle, scheduleCycleAlarms } from './catchup';
import { bangkokMs, buildDefaultCycle } from './cycle';
import { markCycleFailed, runBillingForCycle } from './runBilling';
import { saveEnergyImport, type EnergyImport } from './energyImportStore';
import { deleteBillingCycle, getReport, listCycles, setBillingProfile, defaultBillingProfile, upsertCycle } from './store';

vi.mock('./aggregate', () => ({ aggregateEnergy: vi.fn() }));
vi.mock('./ensureFt', () => ({
  ensureFtForMonth: async () => ({ bahtPerKwh: 0.16, source: 'auto' }),
  refreshFtAuto: async () => [],
}));
vi.mock('@/utils/api', () => ({ resolveDeviceNames: async () => ({}) }));

const cycle = buildDefaultCycle({ year: 2026, month: 12 });
const midCycle = bangkokMs(2026, 12, 25, 13, 30);

function energyReturns(kWh: number) {
  vi.mocked(aggregateEnergy).mockResolvedValue({
    perDevice: [
      { deviceId: 'm', kWh, rawDays: 1, prorated: true, source: 'hours', incomplete: false, coveredFromMs: cycle.startAt, coveredToMs: Date.now() },
    ],
    totalKWh: kWh,
    incomplete: false,
    coveredFromMs: cycle.startAt,
  });
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(midCycle);
  const store: Record<string, unknown> = {};
  vi.spyOn(chrome.storage.local, 'get').mockImplementation(async () => structuredClone(store));
  vi.spyOn(chrome.storage.local, 'set').mockImplementation(async (items) => {
    Object.assign(store, structuredClone(items));
  });
  await setBillingProfile({ ...defaultBillingProfile(), deviceIds: ['m'] });
  await upsertCycle(cycle);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps the cycle open when billed before it ends, then bills it again at the end', async () => {
  energyReturns(40);
  const report = await runBillingForCycle(cycle);
  expect(report.asOfMs).toBe(midCycle);
  const share = (midCycle - cycle.startAt) / (cycle.endAt - cycle.startAt);
  expect(report.forecast?.kWh).toBeCloseTo(40 / share, 1);
  expect(report.forecast!.grandTotal).toBeGreaterThan(report.breakdown.grandTotal);
  expect(aggregateEnergy).toHaveBeenLastCalledWith(['m'], cycle.startAt, bangkokMs(2026, 12, 25, 14, 0));

  await catchupPendingCycles();
  expect((await listCycles()).map((c) => c.status)).toEqual(['pending']);

  vi.setSystemTime(cycle.endAt);
  energyReturns(200);
  await catchupPendingCycles();
  const final = await getReport(cycle.id);
  expect(final?.totalKWh).toBe(200);
  expect(final?.asOfMs).toBeUndefined();
  expect(final?.forecast).toBeUndefined();
  expect(aggregateEnergy).toHaveBeenLastCalledWith(['m'], cycle.startAt, cycle.endAt);
  expect((await listCycles()).map((c) => c.status)).toEqual(['pending', 'completed']);
});

it('holds an ended cycle until the plug file covers it, reusing the meter reading taken at the end', async () => {
  const row = (deviceId: string, kWh: number, awaitingImport = false) => ({
    deviceId, kWh, rawDays: 1, prorated: true, source: 'hours' as const, incomplete: false, coveredFromMs: cycle.startAt, coveredToMs: cycle.endAt, awaitingImport,
  });
  const returns = (...perDevice: ReturnType<typeof row>[]) =>
    vi.mocked(aggregateEnergy).mockResolvedValue({ perDevice, totalKWh: 0, incomplete: false, coveredFromMs: cycle.startAt });
  const file = (uploadedAt: number) =>
    ({
      id: 'f',
      deviceId: 'plug',
      uploadedAt,
      points: [{ startMs: bangkokMs(2027, 1, 19, 23, 0), kwh: 0 }],
    }) as EnergyImport;
  const statuses = async () => (await listCycles()).map((c) => c.status);
  const alarm = vi.fn();
  vi.stubGlobal('chrome', { ...chrome, alarms: { create: alarm } });

  await setBillingProfile({ ...defaultBillingProfile(), deviceIds: ['plug', 'm', 'gap'] });
  vi.setSystemTime(cycle.endAt);
  returns(row('plug', 5, true), row('m', 100), { ...row('gap', 50), incomplete: true });
  await billEndedCycles();
  expect(await statuses()).toEqual(['pending', 'pending']);
  expect((await getReport(cycle.id))?.asOfMs).toBe(cycle.endAt);

  // ไม่คำนวณซ้ำ และไม่ตั้ง alarm วนเองระหว่างรอ
  vi.mocked(aggregateEnergy).mockClear();
  alarm.mockClear();
  await saveEnergyImport(file(cycle.endAt - 1));
  await billEndedCycles();
  await scheduleCycleAlarms();
  expect(aggregateEnergy).not.toHaveBeenCalled();
  expect(alarm.mock.calls.every(([name]) => name !== `billing-cycle-end:${cycle.id}`)).toBe(true);

  // รอบถัดไปที่ผู้ใช้แก้วันสิ้นสุดแล้วต้องไม่ถูกเขียนทับ
  const edited = { ...(await listCycles())[0]!, endAt: bangkokMs(2027, 2, 25, 17, 0) };
  await upsertCycle(edited);

  vi.setSystemTime(bangkokMs(2027, 1, 25, 9, 0));
  returns(row('plug', 8), { ...row('gap', 20), incomplete: true });
  await saveEnergyImport(file(Date.now()));
  await billEndedCycles();
  expect(aggregateEnergy).toHaveBeenCalledWith(['plug', 'gap'], cycle.startAt, cycle.endAt);
  const final = await getReport(cycle.id);
  expect(final?.perDevice.map((d) => [d.deviceId, d.kWh])).toEqual([['plug', 8], ['m', 100], ['gap', 50]]);
  expect(final?.totalKWh).toBe(158);
  expect(final?.energyIncomplete).toBe(true);
  expect(final?.asOfMs).toBeUndefined();
  expect(final?.waiting).toBeUndefined();
  expect(await listCycles()).toEqual([edited, { ...cycle, status: 'completed' }]);
});

it('starts the next cycle where a short one ended, without overwriting it', async () => {
  // ย้ายรอบไปจบตรงวันเริ่มเดิม — id เดิมจึงตรงกับ id ของรอบถัดไป
  const short = { ...cycle, startAt: bangkokMs(2026, 12, 15, 17, 0), endAt: cycle.startAt };
  await upsertCycle(short);
  energyReturns(40);
  await billEndedCycles();
  expect(await listCycles()).toEqual([
    { ...cycle, id: `${cycle.id}-next` },
    { ...short, status: 'completed' },
  ]);
});

it('does not let a slow preliminary run overwrite the bill closed meanwhile', async () => {
  vi.setSystemTime(cycle.endAt - 1000);
  energyReturns(190);
  let release = () => {};
  const result = await aggregateEnergy([], 0, 0);
  vi.mocked(aggregateEnergy).mockImplementationOnce(async () => {
    await new Promise<void>((resolve) => { release = resolve; });
    return result;
  });
  const preliminary = runBillingForCycle(cycle);
  await vi.waitFor(() => expect(aggregateEnergy).toHaveBeenCalledWith(['m'], cycle.startAt, cycle.endAt));

  vi.setSystemTime(cycle.endAt);
  energyReturns(200);
  const closing = billEndedCycles();
  await vi.advanceTimersByTimeAsync(0);
  release();
  expect((await preliminary).asOfMs).toBeDefined();
  await closing;

  // คลิกที่มาถึงหลังรอบปิดแล้วได้บิลเดิม ไม่คำนวณทับ
  energyReturns(999);
  expect((await runBillingForCycle(cycle)).totalKWh).toBe(200);
  expect((await getReport(cycle.id))?.asOfMs).toBeUndefined();
  expect((await listCycles()).map((c) => c.status)).toEqual(['pending', 'completed']);
});

it('drops readings kept while waiting for a file when the start day changes', async () => {
  vi.setSystemTime(cycle.endAt);
  const row = (deviceId: string, kWh: number, awaitingImport = false) => ({
    deviceId, kWh, rawDays: 1, prorated: true, source: 'hours' as const, incomplete: false, coveredFromMs: cycle.startAt, coveredToMs: cycle.endAt, awaitingImport,
  });
  const returns = (...perDevice: ReturnType<typeof row>[]) =>
    vi.mocked(aggregateEnergy).mockResolvedValue({ perDevice, totalKWh: 0, incomplete: false, coveredFromMs: cycle.startAt });
  await setBillingProfile({ ...defaultBillingProfile(), deviceIds: ['plug', 'm'] });
  returns(row('plug', 5, true), row('m', 100));
  await runBillingForCycle(cycle);

  const later = { ...cycle, startAt: bangkokMs(2027, 1, 10, 17, 0) };
  await upsertCycle(later);
  returns(row('plug', 2), row('m', 30));
  const report = await runBillingForCycle(later);
  expect(aggregateEnergy).toHaveBeenLastCalledWith(['plug', 'm'], later.startAt, later.endAt);
  expect(report.totalKWh).toBe(32);
});

it('opens the next cycle after the active one is deleted, keeping the closed bill', async () => {
  vi.setSystemTime(cycle.endAt);
  energyReturns(200);
  await billEndedCycles();
  const [next, closed] = await listCycles();
  await deleteBillingCycle(next!.id);
  await ensureCurrentCycle();
  expect(await listCycles()).toEqual([next, closed]);
  expect((await getReport(closed!.id))?.totalKWh).toBe(200);
});

it.each(['edited', 'deleted'])('does not write back a cycle %s while it is being billed', async (change) => {
  const edited = { ...cycle, startAt: bangkokMs(2026, 12, 22, 17, 0) };
  energyReturns(40);
  const result = await aggregateEnergy([], 0, 0);
  vi.mocked(aggregateEnergy).mockImplementationOnce(async () => {
    if (change === 'edited') await upsertCycle(edited);
    else await deleteBillingCycle(cycle.id);
    return result;
  });
  await expect(runBillingForCycle(cycle)).rejects.toThrow('ลองคำนวณอีกครั้ง');
  await markCycleFailed(cycle, 'x');
  expect(await listCycles()).toEqual(change === 'edited' ? [edited] : []);
  expect(await getReport(cycle.id)).toBeNull();
});

it('opens a new cycle after a delete even when an ended one still waits for its file', async () => {
  vi.setSystemTime(cycle.endAt);
  await setBillingProfile({ ...defaultBillingProfile(), deviceIds: ['plug'] });
  vi.mocked(aggregateEnergy).mockResolvedValue({
    perDevice: [
      { deviceId: 'plug', kWh: 5, rawDays: 1, prorated: true, source: 'hours', incomplete: false, coveredFromMs: cycle.startAt, coveredToMs: cycle.endAt, awaitingImport: true },
    ],
    totalKWh: 5,
    incomplete: false,
    coveredFromMs: cycle.startAt,
  });
  await billEndedCycles();
  const [next, waiting] = await listCycles();
  await deleteBillingCycle(next!.id);
  await ensureCurrentCycle();
  await ensureCurrentCycle();
  expect(await listCycles()).toEqual([next, waiting]);
});
