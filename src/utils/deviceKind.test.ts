import { describe, expect, it } from 'vitest';
import {
  buildSwitchParams,
  classifyDevice,
  mergeParamsFromPush,
  mergeSwitchParams,
  readSwitchOn,
  resolveSwitchControlParams,
} from '@/utils/deviceKind';

describe('deviceKind', () => {
  it('classifies POWCT as meter', () => {
    expect(classifyDevice({ productModel: 'POWCT', params: {} })).toBe('meter');
  });

  it('classifies switch params as switch', () => {
    expect(classifyDevice({ productModel: 'BASIC', params: { switch: 'off' } })).toBe('switch');
  });

  it('reads single switch state', () => {
    expect(readSwitchOn({ switch: 'on' })).toBe(true);
    expect(readSwitchOn({ switch: 'off' })).toBe(false);
  });

  it('builds multi-outlet switch params', () => {
    expect(
      buildSwitchParams({ switches: [{ outlet: 0, switch: 'off' }] }, true),
    ).toEqual({ switches: [{ outlet: 0, switch: 'on' }] });
  });

  it('merges switch patch into existing params', () => {
    expect(mergeSwitchParams({ switch: 'off', power: 100 }, true)).toEqual({
      switch: 'on',
      power: 100,
    });
  });

  it('reads numeric switch state', () => {
    expect(readSwitchOn({ switch: 1 })).toBe(true);
    expect(readSwitchOn({ switch: 0 })).toBe(false);
  });

  it('merges non-switch fields alongside switch push', () => {
    expect(
      mergeParamsFromPush({ switch: 'off', power: 1 }, { switch: 'on', power: 12 }),
    ).toEqual({ switch: 'on', power: 12 });
  });

  it('keeps meter readings pushed together with switches', () => {
    expect(
      mergeParamsFromPush(
        { switches: [{ outlet: 0, switch: 'on' }], power: 15951 },
        { switches: [{ outlet: 0, switch: 'off' }], power: 0 },
      ),
    ).toEqual({ switches: [{ outlet: 0, switch: 'off' }], power: 0 });
  });

  it('merges multi-outlet switch push by outlet', () => {
    expect(
      mergeParamsFromPush(
        { switches: [{ outlet: 0, switch: 'off' }, { outlet: 1, switch: 'on' }] },
        { switches: [{ outlet: 0, switch: 'on' }] },
      ),
    ).toEqual({
      switches: [
        { outlet: 0, switch: 'on' },
        { outlet: 1, switch: 'on' },
      ],
    });
  });
});

describe('resolveSwitchControlParams', () => {
  const multi = {
    switches: [
      { outlet: 0, switch: 'off' },
      { outlet: 1, switch: 'off' },
    ],
  };

  it('keeps live multi-outlet switches when present', () => {
    expect(resolveSwitchControlParams({ ...multi, rssi: -40 }, { switch: 'on' })).toEqual({
      ...multi,
      rssi: -40,
    });
  });

  it('restores switches template when live cache degraded to singular switch', () => {
    const resolved = resolveSwitchControlParams({ switch: 'on', rssi: -50 }, multi);
    expect(Array.isArray(resolved.switches)).toBe(true);
    expect(resolved.switches).toEqual(multi.switches);
    expect(resolved.rssi).toBe(-50);
    expect(buildSwitchParams(resolved, false)).toEqual({
      switches: [
        { outlet: 0, switch: 'off' },
        { outlet: 1, switch: 'off' },
      ],
    });
  });

  it('falls back to template when live params missing', () => {
    expect(resolveSwitchControlParams(undefined, multi)).toEqual(multi);
  });

  it('strips singular switch when restoring multi-outlet template', () => {
    expect(resolveSwitchControlParams({ switch: 'on', rssi: -40 }, multi)).toEqual({
      rssi: -40,
      switches: multi.switches,
    });
  });
});

describe('dual switch/switches keys', () => {
  it('readSwitchOn prefers switches array over stale singular switch', () => {
    expect(
      readSwitchOn({
        switch: 'on',
        switches: [
          { outlet: 0, switch: 'off' },
          { outlet: 1, switch: 'off' },
        ],
      }),
    ).toBe(false);
  });

  it('mergeSwitchParams drops singular switch when writing outlets', () => {
    expect(
      mergeSwitchParams(
        {
          switch: 'on',
          switches: [
            { outlet: 0, switch: 'on' },
            { outlet: 1, switch: 'on' },
          ],
          rssi: -30,
        },
        false,
      ),
    ).toEqual({
      rssi: -30,
      switches: [
        { outlet: 0, switch: 'off' },
        { outlet: 1, switch: 'off' },
      ],
    });
  });
});
