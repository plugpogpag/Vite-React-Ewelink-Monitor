import { useMemo, type ReactNode } from 'react';
import { Card, Segmented, Typography } from 'antd';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  BarElement,
  ArcElement,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type {
  DeviceHourSeries,
  PivotedHistoryRow,
} from '@/billing/energyHistoryPivot';
import { deviceSharePercents, rankDeviceTotals } from '@/billing/energyHistoryStats';
import { formatKwh } from '@/billing/moneyFormat';
import { tokens } from '@/theme/theme';
import EnergyHistoryHeatmap from './EnergyHistoryHeatmap';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  BarElement,
  ArcElement,
);

const { Text } = Typography;

const SERIES_COLORS = [
  tokens.brand.primary,
  tokens.brand.highlight,
  tokens.brand.accent,
  tokens.brand.success,
  tokens.brand.emphasis,
  tokens.brand.primaryMid,
  tokens.brand.slate700,
] as const;

export type ChartStyle = 'line' | 'stacked' | 'pie';

type Props = {
  rows: PivotedHistoryRow[];
  series: DeviceHourSeries[];
  rangeStartDayMs: number;
  rangeEndDayMs: number;
  deviceIds: string[];
  /** รายการที่บวกกันได้โดยไม่นับซ้ำ — ใช้กับกองซ้อน พาย และยอดรวม */
  totalIds: string[];
  deviceNameById: Record<string, string>;
  viewMode: 'day' | 'hour';
  chartStyle: ChartStyle;
  onChartStyleChange: (style: ChartStyle) => void;
};

/** Stable color per device — same index in `deviceIds` across line + ranking charts. */
function colorForDevice(deviceId: string, deviceIds: string[]): string {
  const i = deviceIds.indexOf(deviceId);
  const idx = i >= 0 ? i : 0;
  return SERIES_COLORS[idx % SERIES_COLORS.length]!;
}

function labelForRow(row: PivotedHistoryRow, viewMode: 'day' | 'hour'): string {
  if (viewMode === 'hour' && row.time) {
    return `${row.date.slice(5)} ${row.time.slice(0, 5)}`;
  }
  return row.date;
}

export default function EnergyHistoryChart({
  rows,
  series,
  rangeStartDayMs,
  rangeEndDayMs,
  deviceIds,
  totalIds,
  deviceNameById,
  viewMode,
  chartStyle,
  onChartStyleChange,
}: Props) {
  const stacked = chartStyle === 'stacked';
  const isPie = chartStyle === 'pie';

  const lineData = useMemo(() => {
    if (isPie) return null;
    const labels = rows.map((r) => labelForRow(r, viewMode));
    return {
      labels,
      datasets: (stacked ? totalIds : deviceIds).map((id, i) => {
        const color = colorForDevice(id, deviceIds);
        return {
          label: deviceNameById[id] ?? id,
          data: rows.map((r) => r.byDevice[id] ?? 0),
          borderColor: color,
          backgroundColor: stacked ? `${color}99` : `${color}33`,
          borderWidth: 2,
          pointRadius: viewMode === 'hour' ? 0 : 2,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: stacked ? (i === 0 ? 'origin' : '-1') : false,
          stack: stacked ? 'kwh' : undefined,
        };
      }),
    };
  }, [rows, deviceIds, totalIds, deviceNameById, viewMode, stacked, isPie]);

  const ranking = useMemo(
    () =>
      !isPie && deviceIds.length > 1 ? rankDeviceTotals(rows, deviceIds) : [],
    [rows, deviceIds, isPie],
  );

  const shares = useMemo(
    () =>
      isPie && totalIds.length > 0 ? deviceSharePercents(rows, totalIds) : [],
    [rows, totalIds, isPie],
  );

  const barData = useMemo(() => {
    if (ranking.length === 0) return null;
    return {
      labels: ranking.map((r) => deviceNameById[r.deviceId] ?? r.deviceId),
      datasets: [
        {
          label: 'kWh',
          data: ranking.map((r) => r.kWh),
          backgroundColor: ranking.map((r) => colorForDevice(r.deviceId, deviceIds)),
          borderRadius: 4,
        },
      ],
    };
  }, [ranking, deviceIds, deviceNameById]);

  const pieData = useMemo(() => {
    if (shares.length === 0) return null;
    return {
      labels: shares.map((s) => deviceNameById[s.deviceId] ?? s.deviceId),
      datasets: [
        {
          data: shares.map((s) => s.kWh),
          backgroundColor: shares.map((s) => colorForDevice(s.deviceId, deviceIds)),
          borderColor: tokens.surface,
          borderWidth: 2,
        },
      ],
    };
  }, [shares, deviceIds, deviceNameById]);

  const lineOptions = useMemo(() => {
    if (isPie) return null;
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index' as const, intersect: false },
      plugins: {
        legend: {
          position: 'bottom' as const,
          labels: { boxWidth: 12, font: { size: 11 } },
        },
        tooltip: {
          callbacks: {
            label: (ctx: { dataset: { label?: string }; parsed: { y: number | null } }) =>
              `${ctx.dataset.label ?? ''}: ${formatKwh(ctx.parsed.y ?? 0)} kWh`,
          },
        },
      },
      scales: {
        x: {
          stacked,
          ticks: {
            maxRotation: 45,
            autoSkip: true,
            maxTicksLimit: viewMode === 'hour' ? 12 : 16,
            font: { size: 10 },
          },
          grid: { color: `${tokens.border}88` },
        },
        y: {
          stacked,
          beginAtZero: true,
          title: { display: true, text: 'kWh', font: { size: 11 } },
          grid: { color: `${tokens.border}88` },
          ticks: { font: { size: 10 } },
        },
      },
    };
  }, [stacked, viewMode, isPie]);

  const barOptions = useMemo(
    () => ({
      indexAxis: 'y' as const,
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: { parsed: { x: number | null } }) =>
              `${formatKwh(ctx.parsed.x ?? 0)} kWh`,
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          title: { display: true, text: 'kWh', font: { size: 11 } },
          grid: { color: `${tokens.border}88` },
        },
        y: {
          ticks: { font: { size: 11 } },
          grid: { display: false },
        },
      },
    }),
    [],
  );

  const pieOptions = useMemo(() => {
    if (!isPie) return null;
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom' as const,
          labels: { boxWidth: 12, font: { size: 11 } },
        },
        tooltip: {
          callbacks: {
            label: (ctx: {
              label?: string;
              parsed: number;
              dataIndex: number;
            }) => {
              const share = shares[ctx.dataIndex];
              const pct = share ? share.percent.toFixed(1) : '0.0';
              return `${ctx.label ?? ''}: ${formatKwh(ctx.parsed)} kWh (${pct}%)`;
            },
          },
        },
      },
    };
  }, [shares, isPie]);

  return (
    <SpaceBlock>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text strong style={{ fontSize: 13 }}>
          กราฟการใช้ไฟ
        </Text>
        <Segmented
          size="small"
          value={chartStyle}
          onChange={(v) => onChartStyleChange(v as ChartStyle)}
          options={[
            { label: 'เส้น', value: 'line' },
            { label: 'กองซ้อน', value: 'stacked' },
            { label: 'พาย', value: 'pie' },
          ]}
        />
      </div>
      <Card
        size="small"
        style={{ borderColor: tokens.border }}
        styles={{ body: { padding: 12, height: 280 } }}
      >
        {isPie && pieData && pieOptions ? (
          <Doughnut data={pieData} options={pieOptions} />
        ) : isPie ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            ไม่มีข้อมูลสำหรับพาย
          </Text>
        ) : lineData && lineOptions ? (
          <Line data={lineData} options={lineOptions} />
        ) : null}
      </Card>

      {!isPie && barData ? (
        <>
          <Text strong style={{ fontSize: 13, display: 'block', marginTop: 8 }}>
            อันดับมิเตอร์ในช่วงนี้
          </Text>
          <Card
            size="small"
            style={{ borderColor: tokens.border }}
            styles={{ body: { padding: 12, height: Math.max(120, ranking.length * 36 + 48) } }}
          >
            <Bar data={barData} options={barOptions} />
          </Card>
        </>
      ) : null}

      {isPie && shares.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {shares.map((s) => (
            <Text key={s.deviceId} type="secondary" style={{ fontSize: 12 }}>
              <span
                style={{
                  display: 'inline-block',
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  background: colorForDevice(s.deviceId, deviceIds),
                  marginRight: 6,
                }}
              />
              {deviceNameById[s.deviceId] ?? s.deviceId}: {s.percent.toFixed(1)}% (
              {formatKwh(s.kWh)} kWh)
            </Text>
          ))}
        </div>
      ) : null}

      <EnergyHistoryHeatmap
        series={series}
        rangeStartDayMs={rangeStartDayMs}
        rangeEndDayMs={rangeEndDayMs}
        deviceIds={deviceIds}
        totalIds={totalIds}
        deviceNameById={deviceNameById}
      />
    </SpaceBlock>
  );
}

function SpaceBlock({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{children}</div>;
}
