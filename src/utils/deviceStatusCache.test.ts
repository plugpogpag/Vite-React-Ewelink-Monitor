import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queryKeys';
import type { EwelinkDevice } from '@/utils/api';
import {
  buildStatusMapFromDevices,
  patchSwitchInStatusCaches,
  seedStatusesFromDevices,
} from '@/utils/deviceStatusCache';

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
