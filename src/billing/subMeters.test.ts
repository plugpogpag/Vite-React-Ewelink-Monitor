import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildProfileSeries,
  idsForTotal,
  loadSubMeterRules,
  meterIdsToFetch,
  netPeriodKwh,
} from './subMeters';

const row = (startMs: number, consumption: number) => ({
  key: `${startMs}`, startMs, date: '2026/12/14', time: '00:00-01:00', consumption,
});
const profile = (id: string, mainId: string, ...subIds: string[]) => ({ id, mainId, subIds });

afterEach(() => vi.unstubAllGlobals());

it('gives pairs saved by 1.2.x a stable id', async () => {
  vi.stubGlobal('chrome', {
    storage: { local: { get: async () => ({ energy_sub_meters: [{ mainId: 'main', subIds: ['sub'] }] }) } },
  });
  expect(await loadSubMeterRules()).toEqual([profile('profile:main', 'main', 'sub')]);
});

describe('buildProfileSeries', () => {
  it('subtracts subs per hour, clamps negatives and leaves the meters alone', () => {
    const meters = [
      { deviceId: 'main', rows: [row(0, 5), row(1, 1)] },
      { deviceId: 'sub', rows: [row(0, 1.2), row(1, 2)] },
    ];
    const r = buildProfileSeries(meters, [profile('p', 'main', 'sub')]);
    expect(r.series.map((s) => s.deviceId)).toEqual(['p']);
    expect(r.series[0]!.rows.map((x) => x.consumption)).toEqual([3.8, 0]);
    expect(r.clampedHours).toEqual({ p: 1 });
    expect(r.missingSubs).toEqual({});
    expect(meters[0]!.rows.map((x) => x.consumption)).toEqual([5, 1]);
  });

  it('reports subs without data', () => {
    const r = buildProfileSeries([{ deviceId: 'main', rows: [row(0, 5)] }], [profile('p', 'main', 'sub')]);
    expect(r.series[0]!.rows[0]!.consumption).toBe(5);
    expect(r.missingSubs).toEqual({ p: ['sub'] });
  });
});

it('fetches each real meter once', () => {
  expect(meterIdsToFetch(['p', 'sub', 'x'], [profile('p', 'main', 'sub')])).toEqual(['main', 'sub', 'x']);
});

it('deducts a nested sub only once within a profile', () => {
  const meters = [['a', 10], ['b', 5], ['c', 2]].map(([id, kwh]) => ({
    deviceId: id as string, rows: [row(0, kwh as number)],
  }));
  const r = buildProfileSeries(meters, [profile('p', 'a', 'b', 'c'), profile('q', 'b', 'c')]);
  expect(r.series.map((s) => s.rows[0]!.consumption)).toEqual([5, 3]);
});

describe('idsForTotal', () => {
  const rules = [profile('p', 'main', 'sub'), profile('q', 'main', 'other')];
  it.each([
    [['main', 'sub'], ['main']],
    [['sub', 'main', 'x'], ['main', 'x']],
    [['p', 'sub'], ['p', 'sub']],
    [['p', 'main'], ['main']],
    [['p', 'other'], ['p']],
    [['p', 'q'], ['p']],
  ])('%j counts %j', (selected, expected) => {
    expect(idsForTotal(selected, rules)).toEqual(expected);
  });

  it('follows nesting through several levels', () => {
    const deep = [profile('p', 'a', 'b'), profile('q', 'b', 'c')];
    expect(idsForTotal(['c', 'a'], deep)).toEqual(['a']);
    expect(idsForTotal(['p', 'q', 'c'], deep)).toEqual(['p', 'q', 'c']);
  });

  it('keeps one meter when two are set inside each other', () => {
    expect(idsForTotal(['a', 'b'], [profile('p', 'a', 'b'), profile('q', 'b', 'a')])).toHaveLength(1);
  });
});

describe('netPeriodKwh', () => {
  it('nets only subs present in the list', () => {
    const r = netPeriodKwh(
      [{ deviceId: 'main', kWh: 100 }, { deviceId: 'sub', kWh: 30 }],
      [profile('p', 'main', 'sub', 'other')],
    );
    expect(r.perDevice.map((d) => d.kWh)).toEqual([70, 30]);
    expect(r.netted).toEqual({ main: ['sub'] });
    expect(netPeriodKwh([{ deviceId: 'main', kWh: 100 }], [profile('p', 'main', 'sub')]).perDevice[0]!.kWh).toBe(100);
  });

  it('nets the subs of every profile of a main, once each', () => {
    const r = netPeriodKwh(
      [{ deviceId: 'main', kWh: 100 }, { deviceId: 'a', kWh: 30 }, { deviceId: 'b', kWh: 10 }],
      [profile('p', 'main', 'a'), profile('q', 'main', 'a', 'b')],
    );
    expect(r.perDevice.map((d) => d.kWh)).toEqual([60, 30, 10]);
  });

  it('keeps the bill total equal to the outermost meter at any nesting', () => {
    const a = { deviceId: 'a', kWh: 10 };
    const b = { deviceId: 'b', kWh: 5 };
    const c = { deviceId: 'c', kWh: 2 };
    const all = [profile('p', 'a', 'b'), profile('q', 'a', 'c'), profile('r', 'b', 'c')];
    expect(netPeriodKwh([a, b, c], all).perDevice.map((d) => d.kWh)).toEqual([5, 3, 2]);
    expect(netPeriodKwh([a, c], [all[0]!, all[2]!]).perDevice.map((d) => d.kWh)).toEqual([8, 2]);
  });
});
