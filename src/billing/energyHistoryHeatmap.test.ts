import { describe, expect, it } from 'vitest';
import { bangkokMs } from './cycle';
import {
  buildDayHourHeatmap,
  heatmapCellColor,
} from './energyHistoryHeatmap';
import type { DeviceHourSeries } from './energyHistoryPivot';
import type { HoursKwhRow } from './hoursKwhRows';

function hr(startMs: number, consumption: number): HoursKwhRow {
  return { key: `${startMs}`, startMs, date: '', time: '', consumption };
}

describe('buildDayHourHeatmap', () => {
  it('fills day×hour cells and sums total', () => {
    const day0 = bangkokMs(2026, 7, 29, 0, 0);
    const day1 = bangkokMs(2026, 7, 30, 0, 0);
    const series: DeviceHourSeries[] = [
      {
        deviceId: 'a',
        rows: [
          hr(bangkokMs(2026, 7, 29, 18, 0), 1),
          hr(bangkokMs(2026, 7, 30, 18, 0), 2),
        ],
      },
      {
        deviceId: 'b',
        rows: [hr(bangkokMs(2026, 7, 30, 18, 0), 3)],
      },
    ];

    const total = buildDayHourHeatmap(series, day0, day1, 'total');
    expect(total.dayLabels).toEqual(['2026/07/29', '2026/07/30']);
    expect(total.values[0]![18]).toBe(1);
    expect(total.values[1]![18]).toBe(5);
    expect(total.max).toBe(5);

    const onlyA = buildDayHourHeatmap(series, day0, day1, 'a');
    expect(onlyA.values[1]![18]).toBe(2);
  });
});

describe('heatmapCellColor', () => {
  it('returns pale for zero', () => {
    expect(heatmapCellColor(0, 10)).toBe('#EEF2F8');
  });
});
