import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queryKeys';
import type { EwelinkDevice } from '@/utils/api';
import {
  applyDeviceStatusPush,
  buildStatusMapFromDevices,
  clearLastAppliedDeviceSeq,
  clearRecentSwitchToggle,
  patchSwitchInStatusCaches,
  seedStatusesFromDevices,
} from '@/utils/deviceStatusCache';

beforeEach(() => {
  clearLastAppliedDeviceSeq();
});

function makeDevice(
  id: string,
  online: boolean,
  params?: Record<string, unknown>,
): EwelinkDevice {
  return {
    itemType: 1,
    itemData: {
      deviceid: id,
      name: id,
      online,
      ui: '',
      brandName: 'Sonoff',
      productModel: 'POWCT',
      params,
    },
  };
}

describe('buildStatusMapFromDevices', () => {
  it('maps deviceid → online + params (empty object when params missing)', () => {
    const map = buildStatusMapFromDevices([
      makeDevice('a', true, { power: 12 }),
      makeDevice('b', false),
    ]);
    expect(map).toEqual({
      a: { online: true, params: { power: 12 } },
      b: { online: false, params: {} },
    });
  });
});

describe('seedStatusesFromDevices', () => {
  it('writes sorted deviceStatuses query key for the devices list', () => {
    const qc = new QueryClient();
    const idsKey = queryKeys.deviceStatuses(['a', 'b']);

    seedStatusesFromDevices(qc, [
      makeDevice('b', true, { power: 1 }),
      makeDevice('a', false, { power: 2 }),
    ]);
    expect(qc.getQueryData(idsKey)).toEqual({
      b: { online: true, params: { power: 1 } },
      a: { online: false, params: { power: 2 } },
    });

    seedStatusesFromDevices(qc, [makeDevice('a', true, { power: 99 })]);
    expect(qc.getQueryData(queryKeys.deviceStatuses(['a']))).toEqual({
      a: { online: true, params: { power: 99 } },
    });
  });

  it('keeps live multi-outlet params when list seed is weaker', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['m5']);
    const liveSwitches = [
      { outlet: 0, switch: 'on' },
      { outlet: 1, switch: 'off' },
    ];
    qc.setQueryData(key, {
      m5: { online: true, params: { switches: liveSwitches, rssi: -40 } },
    });

    seedStatusesFromDevices(qc, [makeDevice('m5', false, { switch: 'off' })]);

    expect(qc.getQueryData(key)).toEqual({
      m5: {
        online: false,
        params: { switches: liveSwitches, rssi: -40 },
      },
    });
  });

  it('keeps live dSeq across list re-seed', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['m1']);
    qc.setQueryData(key, {
      m1: { online: true, params: { power: 10 }, dSeq: 42 },
    });

    seedStatusesFromDevices(qc, [makeDevice('m1', true, { power: 1 })]);

    expect(qc.getQueryData(key)).toEqual({
      m1: { online: true, params: { power: 10 }, dSeq: 42 },
    });
  });
});

describe('patchSwitchInStatusCaches', () => {
  it('does not drop switches when cache row only has singular switch', () => {
    const qc = new QueryClient();
    const ids = ['m5'];
    const key = queryKeys.deviceStatuses(ids);
    const multi = {
      switches: [
        { outlet: 0, switch: 'off' },
        { outlet: 1, switch: 'off' },
        { outlet: 2, switch: 'off' },
        { outlet: 3, switch: 'off' },
      ],
    };
    qc.setQueryData(key, {
      m5: { online: true, params: { switch: 'off' } },
    });

    patchSwitchInStatusCaches(qc, 'm5', multi, true);

    const row = qc.getQueryData<Record<string, { params: Record<string, unknown> }>>(key)?.m5;
    expect(row?.params.switches).toEqual([
      { outlet: 0, switch: 'on' },
      { outlet: 1, switch: 'on' },
      { outlet: 2, switch: 'on' },
      { outlet: 3, switch: 'on' },
    ]);
  });
});

describe('per-outlet toggles', () => {
  it('keeps both recent toggles when a stale push arrives, and frees each on its own', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['g2']);
    const state = (a: string, b: string) => ({ switches: [{ outlet: 0, switch: a }, { outlet: 1, switch: b }] });
    const now = () => qc.getQueryData<Record<string, { params: Record<string, unknown> }>>(key)?.g2?.params;
    qc.setQueryData(key, { g2: { online: true, params: state('off', 'off') } });

    patchSwitchInStatusCaches(qc, 'g2', state('off', 'off'), true, 0);
    expect(now()).toEqual(state('on', 'off'));
    patchSwitchInStatusCaches(qc, 'g2', state('on', 'off'), true, 1);

    applyDeviceStatusPush(qc, 'g2', { params: state('off', 'off') });
    expect(now()).toEqual(state('on', 'on'));

    clearRecentSwitchToggle('g2', 0);
    applyDeviceStatusPush(qc, 'g2', { params: state('off', 'off') });
    expect(now()).toEqual(state('off', 'on'));
    clearRecentSwitchToggle('g2', 1);
  });
});

describe('applyDeviceStatusPush d_seq', () => {
  it('applies measurement push and stores dSeq', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['pow']);
    qc.setQueryData(key, { pow: { online: true, params: { power: 100 } } });

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 200 },
      dSeq: 1574303644676,
    });

    expect(qc.getQueryData(key)).toEqual({
      pow: {
        online: true,
        params: { power: 200 },
        dSeq: 1574303644676,
      },
    });
  });

  it('skips update when d_seq matches previous', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['pow']);
    const prev = {
      pow: { online: true, params: { power: 200 }, dSeq: 99 },
    };
    qc.setQueryData(key, prev);

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 999 },
      dSeq: 99,
    });

    expect(qc.getQueryData(key)).toBe(prev);
    expect(qc.getQueryData(key)).toEqual({
      pow: { online: true, params: { power: 200 }, dSeq: 99 },
    });
  });

  it('skips duplicate d_seq even when another deviceStatuses cache lacks the device', () => {
    const qc = new QueryClient();
    const liveKey = queryKeys.deviceStatuses(['pow']);
    const staleFamilyKey = queryKeys.deviceStatuses(['other']);
    qc.setQueryData(liveKey, {
      pow: { online: true, params: { power: 100 } },
    });
    qc.setQueryData(staleFamilyKey, {
      other: { online: true, params: { switch: 'on' } },
    });

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 200 },
      dSeq: 99,
    });
    const afterFirst = qc.getQueryData(liveKey);
    expect(afterFirst).toEqual({
      pow: { online: true, params: { power: 200 }, dSeq: 99 },
    });
    const updatedAtBefore = qc.getQueryState(liveKey)?.dataUpdatedAt;

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 999 },
      dSeq: 99,
    });

    expect(qc.getQueryData(liveKey)).toBe(afterFirst);
    expect(qc.getQueryState(liveKey)?.dataUpdatedAt).toBe(updatedAtBefore);
  });

  it('skips duplicate d_seq after statuses query key remount without dSeq', () => {
    const qc = new QueryClient();
    const oldKey = queryKeys.deviceStatuses(['pow']);
    qc.setQueryData(oldKey, { pow: { online: true, params: { power: 1 } } });

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 200 },
      dSeq: 55,
    });

    const newKey = queryKeys.deviceStatuses(['pow', 'sw']);
    qc.setQueryData(newKey, {
      pow: { online: true, params: { power: 200 } },
      sw: { online: true, params: { switch: 'off' } },
    });
    const remounted = qc.getQueryData(newKey);
    const updatedAtBefore = qc.getQueryState(newKey)?.dataUpdatedAt;

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 999 },
      dSeq: 55,
    });

    expect(qc.getQueryData(newKey)).toBe(remounted);
    expect(qc.getQueryState(newKey)?.dataUpdatedAt).toBe(updatedAtBefore);
  });

  it('updates when d_seq changes', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['pow']);
    qc.setQueryData(key, {
      pow: { online: true, params: { power: 200 }, dSeq: 99 },
    });

    applyDeviceStatusPush(qc, 'pow', {
      params: { power: 300 },
      dSeq: 100,
    });

    expect(qc.getQueryData(key)).toEqual({
      pow: { online: true, params: { power: 300 }, dSeq: 100 },
    });
  });

  it('applies push without d_seq even if previous dSeq exists', () => {
    const qc = new QueryClient();
    const key = queryKeys.deviceStatuses(['sw']);
    qc.setQueryData(key, {
      sw: { online: true, params: { switch: 'off' }, dSeq: 1 },
    });

    applyDeviceStatusPush(qc, 'sw', { params: { switch: 'on' } });

    expect(qc.getQueryData(key)).toEqual({
      sw: { online: true, params: { switch: 'on' }, dSeq: 1 },
    });
  });
});
