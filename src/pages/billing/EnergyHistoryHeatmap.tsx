import { useMemo, useState } from 'react';
import { Card, Select, Typography } from 'antd';
import type { DeviceHourSeries } from '@/billing/energyHistoryPivot';
import {
  buildDayHourHeatmap,
  heatmapCellColor,
} from '@/billing/energyHistoryHeatmap';
import { formatKwh } from '@/billing/moneyFormat';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

const HOURS = Array.from({ length: 24 }, (_, h) => h);

type Props = {
  series: DeviceHourSeries[];
  rangeStartDayMs: number;
  rangeEndDayMs: number;
  deviceIds: string[];
  /** รายการที่นับใน “รวมทุกมิเตอร์” */
  totalIds: string[];
  deviceNameById: Record<string, string>;
};

export default function EnergyHistoryHeatmap({
  series,
  rangeStartDayMs,
  rangeEndDayMs,
  deviceIds,
  totalIds,
  deviceNameById,
}: Props) {
  const deviceIdsKey = deviceIds.join('\0');
  const [source, setSource] = useState<'total' | string>(
    deviceIds.length === 1 ? deviceIds[0]! : 'total',
  );
  const [prevDeviceIdsKey, setPrevDeviceIdsKey] = useState(deviceIdsKey);

  if (deviceIdsKey !== prevDeviceIdsKey) {
    setPrevDeviceIdsKey(deviceIdsKey);
    if (source !== 'total' && !deviceIds.includes(source)) {
      setSource(deviceIds.length === 1 ? deviceIds[0]! : 'total');
    }
  }

  const matrix = useMemo(
    () =>
      buildDayHourHeatmap(
        source === 'total' ? series.filter((s) => totalIds.includes(s.deviceId)) : series,
        rangeStartDayMs,
        rangeEndDayMs,
        source,
      ),
    [series, totalIds, rangeStartDayMs, rangeEndDayMs, source],
  );

  if (matrix.dayLabels.length === 0) return null;

  const cell = 14;
  const labelW = 88;
  const sourceOptions = [
    ...(deviceIds.length > 1 ? [{ value: 'total', label: 'รวมทุกมิเตอร์' }] : []),
    ...deviceIds.map((id) => ({
      value: id,
      label: deviceNameById[id] ?? id,
    })),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <Text strong style={{ fontSize: 13, display: 'block' }}>
            แผนที่ความร้อน (วัน × ชั่วโมง)
          </Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            สีเข้ม = กินไฟมาก — ดู peak รายชั่วโมงและวันผิดปกติ
          </Text>
        </div>
        {sourceOptions.length > 1 ? (
          <Select
            size="small"
            style={{ minWidth: 180 }}
            value={source}
            onChange={setSource}
            options={sourceOptions}
          />
        ) : null}
      </div>

      <Card size="small" style={{ borderColor: tokens.border }} styles={{ body: { padding: 12 } }}>
        <div style={{ overflowX: 'auto' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `${labelW}px repeat(24, ${cell}px)`,
              gap: 1,
              width: 'max-content',
            }}
          >
            <div />
            {HOURS.map((h) => (
              <Text
                key={`h-${h}`}
                type="secondary"
                style={{
                  fontSize: 9,
                  textAlign: 'center',
                  lineHeight: `${cell}px`,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                }}
              >
                {h % 3 === 0 ? String(h).padStart(2, '0') : ''}
              </Text>
            ))}

            {matrix.dayLabels.map((day, di) => (
              <HeatmapRow
                key={matrix.dayStartMs[di]}
                day={day}
                values={matrix.values[di]!}
                max={matrix.max}
                cell={cell}
                labelW={labelW}
              />
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 10,
            fontSize: 11,
            color: tokens.brand.slate500,
          }}
        >
          <span>น้อย</span>
          <div
            style={{
              flex: 1,
              maxWidth: 160,
              height: 8,
              borderRadius: 4,
              background: `linear-gradient(90deg, #EEF2F8, ${tokens.brand.highlight}, ${tokens.brand.accent}, ${tokens.brand.emphasis})`,
            }}
          />
          <span>มาก · สูงสุด {formatKwh(matrix.max)} kWh/ชม.</span>
        </div>
      </Card>
    </div>
  );
}

function HeatmapRow({
  day,
  values,
  max,
  cell,
  labelW,
}: {
  day: string;
  values: number[];
  max: number;
  cell: number;
  labelW: number;
}) {
  return (
    <>
      <Text
        style={{
          fontSize: 10,
          lineHeight: `${cell}px`,
          width: labelW,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        }}
      >
        {day.slice(5)}
      </Text>
      {values.map((v, hour) => (
        <div
          key={`${day}-${hour}`}
          title={`${day} ${String(hour).padStart(2, '0')}:00 — ${formatKwh(v)} kWh`}
          style={{
            width: cell,
            height: cell,
            background: heatmapCellColor(v, max),
            borderRadius: 2,
          }}
        />
      ))}
    </>
  );
}
