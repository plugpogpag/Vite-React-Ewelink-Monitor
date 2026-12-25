import { describe, expect, it } from 'vitest';
import { applySubMeterNetting, withRequiredSubMeters } from './subMeters';

const row = (startMs: number, consumption: number) => ({
  key: `${startMs}`, startMs, date: '2026/12/14', time: '00:00-01:00', consumption,
});

describe('applySubMeterNetting', () => {
  it('subtracts sub meter per hour and clamps negatives', () => {
    const r = applySubMeterNetting(
      [
        { deviceId: 'floor', rows: [row(0, 5), row(1, 1)] },
        { deviceId: 'plug', rows: [row(0, 1.2), row(1, 2)] },
      ],
      [{ mainId: 'floor', subIds: ['plug'] }],
    );
    expect(r.series[0]!.rows.map((x) => x.consumption)).toEqual([3.8, 0]);
    expect(r.series[1]!.rows.map((x) => x.consumption)).toEqual([1.2, 2]);
    expect(r.netted).toEqual({ floor: ['plug'] });
    expect(r.clampedHours).toEqual({ floor: 1 });
  });

  it('leaves main untouched when sub not fetched', () => {
    const s = [{ deviceId: 'floor', rows: [row(0, 5)] }];
    expect(applySubMeterNetting(s, [{ mainId: 'floor', subIds: ['plug'] }]).series[0]).toBe(s[0]);
  });
});

describe('withRequiredSubMeters', () => {
  it('adds subs of selected mains', () => {
    expect(withRequiredSubMeters(['floor'], [{ mainId: 'floor', subIds: ['plug'] }])).toEqual(['floor', 'plug']);
    expect(withRequiredSubMeters(['x'], [{ mainId: 'floor', subIds: ['plug'] }])).toEqual(['x']);
  });
});

import { netPeriodKwh } from './subMeters';
describe('netPeriodKwh', () => {
  it('nets only subs present in the list', () => {
    const r = netPeriodKwh(
      [{ deviceId: 'floor', kWh: 100 }, { deviceId: 'plug', kWh: 30 }],
      [{ mainId: 'floor', subIds: ['plug', 'other'] }],
    );
    expect(r.perDevice.map((d) => d.kWh)).toEqual([70, 30]);
    expect(r.netted).toEqual({ floor: ['plug'] });
    expect(netPeriodKwh([{ deviceId: 'floor', kWh: 100 }], [{ mainId: 'floor', subIds: ['plug'] }]).perDevice[0]!.kWh).toBe(100);
  });
});

