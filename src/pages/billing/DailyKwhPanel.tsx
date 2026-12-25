import { lazy, Suspense, useMemo, useState, type Key } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import {
  pivotDailyHistoryFromHourly,
  pivotHourlyHistory,
  type DeviceHourSeries,
  type PivotedHistoryRow,
} from '@/billing/energyHistoryPivot';
import {
  applySubMeterNetting,
  loadSubMeterRules,
  saveSubMeterRules,
  withRequiredSubMeters,
  type SubMeterRule,
} from '@/billing/subMeters';
import { computeEnergyHistoryStats } from '@/billing/energyHistoryStats';
import { supportsHourlyKwh } from '@/billing/hourlySupport';
import { filterHoursKwhRowsByRange } from '@/billing/hoursKwhRows';
import { bangkokMs } from '@/billing/cycle';
import { formatKwh } from '@/billing/moneyFormat';
import { bangkokDayjs } from '@/utils/dateFormat';
import { useAuthStatusQuery, useFamiliesQuery } from '@/hooks/useAuthQuery';
import { useDevicesQuery } from '@/hooks/useDevicesQuery';
import { useHoursKwhHistoryMutation } from '@/hooks/useHoursKwhHistoryQuery';
import { beDatePickerLocale } from '@/theme/dayjs';
import { tokens } from '@/theme/theme';
import { isEnergyMeterDevice } from './DeviceSelector';
import EnergyHistoryStatStrip from './EnergyHistoryStatStrip';
import type { ChartStyle } from './EnergyHistoryChart';

const EnergyHistoryChart = lazy(() => import('./EnergyHistoryChart'));

type ViewMode = 'day' | 'hour';

const { Text } = Typography;
const { RangePicker } = DatePicker;

const HOUR_MS = 60 * 60 * 1000;
const EMPTY_SERIES: DeviceHourSeries[] = [];
const EMPTY_RULES: SubMeterRule[] = [];
const SUB_METER_RULES_KEY = ['energySubMeterRules'] as const;

function startOfSelectedDayMs(d: Dayjs): number {
  return bangkokMs(d.year(), d.month() + 1, d.date(), 0, 0);
}

function selectedHourMs(d: Dayjs): number {
  return bangkokMs(d.year(), d.month() + 1, d.date(), d.hour(), 0);
}

/** Inclusive end hour → half-open [start, endHour + 1h). */
function hourWindow(range: [Dayjs, Dayjs]): { startAt: number; endAt: number } {
  const startAt = selectedHourMs(range[0]);
  const endAt = selectedHourMs(range[1]) + HOUR_MS;
  return { startAt, endAt: endAt > startAt ? endAt : startAt + HOUR_MS };
}

function maxSelectableDay(): Dayjs {
  return bangkokDayjs(Date.now()).startOf('day');
}

function maxSelectableHour(): Dayjs {
  return bangkokDayjs(Date.now()).startOf('hour');
}

function defaultRange(): [Dayjs, Dayjs] {
  const end = maxSelectableHour();
  return [end.startOf('day').subtract(29, 'day'), end];
}

function lastNDaysRange(n: number): [Dayjs, Dayjs] {
  const end = maxSelectableHour();
  return [end.startOf('day').subtract(n - 1, 'day'), end];
}

function clampSelectedRange(value: [Dayjs, Dayjs] | null): [Dayjs, Dayjs] | null {
  if (!value?.[0] || !value[1]) return value;
  const maxAt = maxSelectableHour();
  let start = value[0].minute(0).second(0).millisecond(0);
  let end = value[1].minute(0).second(0).millisecond(0);
  if (start.isAfter(maxAt)) start = maxAt;
  if (end.isAfter(maxAt)) end = maxAt;
  if (end.isBefore(start)) end = start;
  return [start, end];
}

function isHistoryDaySelectable(current: Dayjs): boolean {
  return !current.startOf('day').isAfter(maxSelectableDay(), 'day');
}

function disabledHistoryHours(date: Dayjs | null): { disabledHours: () => number[] } {
  const maxAt = maxSelectableHour();
  if (!date || date.startOf('day').isBefore(maxAt, 'day')) return { disabledHours: () => [] };
  const maxHour = maxAt.hour();
  return {
    disabledHours: () => {
      const hours: number[] = [];
      for (let h = maxHour + 1; h < 24; h += 1) hours.push(h);
      return hours;
    },
  };
}

export default function DailyKwhPanel() {
  const { data: auth } = useAuthStatusQuery();
  const authenticated = auth?.authenticated ?? false;
  const { data: families = [] } = useFamiliesQuery(authenticated);
  const familyId = families[0]?.id;
  const { data: deviceList = [] } = useDevicesQuery(familyId);

  const meters = useMemo(
    () =>
      deviceList
        .filter((d) => isEnergyMeterDevice(d.itemData))
        .map((d) => ({
          id: d.itemData.deviceid,
          name: d.itemData.name || d.itemData.deviceid,
          model: d.itemData.productModel,
          apikey: d.itemData.apikey,
          hourly: supportsHourlyKwh(d.itemData),
        })),
    [deviceList],
  );

  const meterNameById = useMemo(
    () => Object.fromEntries(meters.map((m) => [m.id, m.name])),
    [meters],
  );

  const [deviceIds, setDeviceIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('line');
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(() => defaultRange());
  
  const queryClient = useQueryClient();
  const { data: subRules = EMPTY_RULES } = useQuery({
    queryKey: SUB_METER_RULES_KEY,
    queryFn: loadSubMeterRules,
  });
  const saveRules = useMutation({
    mutationFn: async (next: SubMeterRule[]) => {
      await saveSubMeterRules(next);
      return next;
    },
    onSuccess: (next) => queryClient.setQueryData(SUB_METER_RULES_KEY, next),
  });
  const updateRules = (next: SubMeterRule[]) => {
    queryClient.setQueryData(SUB_METER_RULES_KEY, next);
    saveRules.mutate(next);
  };

  const mutation = useHoursKwhHistoryMutation();
  const netResult = useMemo(
    () => applySubMeterNetting(mutation.data?.series ?? EMPTY_SERIES, subRules),
    [mutation.data?.series, subRules],
  );
  // มิเตอร์ย่อยที่ไม่ได้เลือกถูกดึงมาเพื่อหักลบเท่านั้น ไม่ต้องแสดง
  const series = useMemo(
    () => netResult.series.filter((s) => deviceIds.includes(s.deviceId)),
    [netResult.series, deviceIds],
  );
  const fetchedAt = mutation.data?.fetchedAt ?? null;

  const singleMeterId = meters.length === 1 ? meters[0]!.id : null;
  if (singleMeterId && deviceIds.length === 0) {
    setDeviceIds([singleMeterId]);
  }

  const windowedSeries = useMemo((): DeviceHourSeries[] => {
    if (!range?.[0] || !range[1] || series.length === 0) return EMPTY_SERIES;
    const { startAt, endAt } = hourWindow(range);
    return series.map((s) => ({
      deviceId: s.deviceId,
      rows: filterHoursKwhRowsByRange(s.rows, startAt, endAt),
    }));
  }, [series, range]);

  const rows = useMemo((): PivotedHistoryRow[] => {
    if (!range?.[0] || !range[1] || windowedSeries.length === 0) return [];
    const { startAt, endAt } = hourWindow(range);
    if (viewMode === 'hour') {
      return pivotHourlyHistory(windowedSeries, startAt, endAt);
    }
    return pivotDailyHistoryFromHourly(
      windowedSeries,
      startOfSelectedDayMs(range[0]),
      startOfSelectedDayMs(range[1]),
    );
  }, [windowedSeries, range, viewMode]);
  const unnettedMains = useMemo(
    () =>
      subRules
        .filter((r) => series.some((s) => s.deviceId === r.mainId) && !netResult.netted[r.mainId])
        .map((r) => meterNameById[r.mainId] ?? r.mainId),
    [subRules, series, netResult.netted, meterNameById],
  );

  const rowsResetKey = useMemo(
    () =>
      `${viewMode}|${range?.[0]?.valueOf() ?? ''}|${range?.[1]?.valueOf() ?? ''}|${series
        .map((s) => s.deviceId)
        .join(',')}|${fetchedAt ?? ''}`,
    [viewMode, range, series, fetchedAt],
  );
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [lastRowsResetKey, setLastRowsResetKey] = useState(rowsResetKey);
  if (rowsResetKey !== lastRowsResetKey) {
    setLastRowsResetKey(rowsResetKey);
    setSelectedRowKeys([]);
  }

  const selectedRows = useMemo(() => {
    if (selectedRowKeys.length === 0) return [];
    const keySet = new Set(selectedRowKeys);
    return rows.filter((r) => keySet.has(r.key));
  }, [rows, selectedRowKeys]);

  const stats = useMemo(
    () => computeEnergyHistoryStats(selectedRows),
    [selectedRows],
  );
  const deviceIdsInSeries = useMemo(() => series.map((s) => s.deviceId), [series]);

  const onDevicesChange = (ids: string[]) => {
    mutation.reset();
    setDeviceIds(ids);
  };

  const onRangeChange = (value: [Dayjs, Dayjs] | null) => {
    setRange(clampSelectedRange(value));
  };

  const onFetch = () => {
    if (deviceIds.length === 0) {
      message.warning('เลือกมิเตอร์อย่างน้อย 1 เครื่อง');
      return;
    }
    if (!range?.[0] || !range[1]) {
      message.warning('เลือกช่วงเวลาก่อน');
      return;
    }

    const selected = withRequiredSubMeters(deviceIds, subRules)
      .map((id) => meters.find((m) => m.id === id))
      .filter((m): m is (typeof meters)[number] => Boolean(m));
    if (selected.length === 0) {
      message.warning('เลือกมิเตอร์ก่อน');
      return;
    }

    mutation.mutate(
      { meters: selected },
      {
        onSuccess: (data) => {
          if (data.warnings.length > 0) {
            message.warning(data.warnings.join(' · '));
            return;
          }
          message.success(`ดึงข้อมูล ${data.series.filter((s) => deviceIds.includes(s.deviceId)).length} มิเตอร์แล้ว`);
        },
        onError: (err) => {
          message.error(err instanceof Error ? err.message : 'ดึงประวัติหน่วยไม่สำเร็จ');
        },
      },
    );
  };

  const columns = useMemo((): ColumnsType<PivotedHistoryRow> => {
    const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };
    const cols: ColumnsType<PivotedHistoryRow> = [
      {
        title: 'วันที่',
        dataIndex: 'date',
        width: 120,
        fixed: 'left',
        render: (v: string) => <Text style={mono}>{v}</Text>,
      },
    ];
    if (viewMode === 'hour') {
      cols.push({
        title: 'ช่วงเวลา',
        dataIndex: 'time',
        width: 110,
        render: (v: string | undefined) => <Text style={mono}>{v ?? '—'}</Text>,
      });
    }
    for (const id of series.map((s) => s.deviceId)) {
      const subs = netResult.netted[id];
      cols.push({
        title: subs
          ? `${meterNameById[id] ?? id} (ไม่รวม ${subs.map((s) => meterNameById[s] ?? s).join(', ')})`
          : (meterNameById[id] ?? id),
        key: id,
        align: 'right',
        width: 120,
        render: (_: unknown, row) => (
          <Text style={mono}>{formatKwh(row.byDevice[id] ?? 0)}</Text>
        ),
      });
    }
    if (series.length > 1) {
      cols.push({
        title: 'รวม',
        dataIndex: 'total',
        align: 'right',
        width: 100,
        render: (v: number) => <Text strong style={mono}>{formatKwh(v)}</Text>,
      });
    }
    return cols;
  }, [viewMode, series, meterNameById, netResult.netted]);

  return (
    <Card
      title="ประวัติหน่วย"
      styles={{ body: { paddingTop: 12 } }}
      style={{ borderColor: tokens.border }}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          message="ดูหน่วยรายวันหรือรายชั่วโมง — เลือกมิเตอร์และช่วงเวลาได้อิสระ"
          description="ข้อมูลสดจากมิเตอร์ประมาณ 31 วัน วันที่เก่ากว่านั้นมาจากไฟล์ที่นำเข้า ช่วงที่ซ้อนกันใช้ค่าจากมิเตอร์"
        />

        {meters.length > 1 ? (
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
              มิเตอร์ซ้อน — หักหน่วยของมิเตอร์ย่อย (เช่น ปลั๊กไฟ) ออกจากมิเตอร์หลัก (เช่น ทั้งชั้น) ทุกชั่วโมง
            </Text>
            <Space direction="vertical" size="small">
              {subRules.map((rule, idx) => (
                <Space key={rule.mainId || idx} wrap>
                  <Select
                    style={{ minWidth: 200 }}
                    placeholder="มิเตอร์หลัก"
                    value={rule.mainId || undefined}
                    onChange={(mainId: string) =>
                      updateRules(subRules.map((r, i) => (i === idx ? { ...r, mainId } : r)))
                    }
                    options={meters
                      .filter((m) => m.id === rule.mainId || !subRules.some((r) => r.mainId === m.id))
                      .map((m) => ({ value: m.id, label: m.name }))}
                  />
                  <Text type="secondary">−</Text>
                  <Select
                    mode="multiple"
                    style={{ minWidth: 240 }}
                    placeholder="มิเตอร์ย่อย"
                    value={rule.subIds}
                    onChange={(subIds: string[]) =>
                      updateRules(subRules.map((r, i) => (i === idx ? { ...r, subIds } : r)))
                    }
                    options={meters
                      .filter((m) => m.id !== rule.mainId)
                      .map((m) => ({ value: m.id, label: m.name }))}
                  />
                  <Button
                    size="small"
                    danger
                    type="link"
                    onClick={() => updateRules(subRules.filter((_, i) => i !== idx))}
                  >
                    ลบ
                  </Button>
                </Space>
              ))}
              <Button
                size="small"
                onClick={() => updateRules([...subRules, { mainId: '', subIds: [] }])}
              >
                + เพิ่มคู่มิเตอร์
              </Button>
            </Space>
          </div>
        ) : null}

        {unnettedMains.length > 0 ? (
          <Alert
            type="warning"
            showIcon
            message={`ยังไม่ได้หักมิเตอร์ย่อยออกจาก ${unnettedMains.join(', ')}`}
            description="มิเตอร์ย่อยไม่มีประวัติรายชั่วโมงจากคลาวด์ — export ประวัติของมิเตอร์ย่อยจาก eWeLink Web แล้วนำเข้าที่การ์ด &quot;นำเข้าประวัติจาก eWeLink Web (XLSX)&quot; ด้านล่าง จากนั้นกดดึงข้อมูลใหม่"
          />
        ) : null}

        {Object.keys(netResult.clampedHours).length > 0 ? (
          <Alert
            type="warning"
            showIcon
            message={`มี ${Object.values(netResult.clampedHours).reduce((a, b) => a + b, 0)} ชั่วโมงที่มิเตอร์ย่อยมากกว่ามิเตอร์หลัก (ปัดเป็น 0) — อาจเพราะเวลาบันทึกของสองเครื่องไม่ตรงกัน`}
          />
        ) : null}

        {!authenticated ? (
          <Alert type="warning" showIcon message="ล็อกอิน eWeLink จาก popup ก่อน" />
        ) : null}

        <Space wrap style={{ width: '100%' }} align="end">
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
              มุมมอง
            </Text>
            <Segmented
              value={viewMode}
              disabled={mutation.isPending}
              onChange={(v) => setViewMode(v as ViewMode)}
              options={[
                { label: 'รายวัน', value: 'day' },
                { label: 'รายชั่วโมง', value: 'hour' },
              ]}
            />
          </div>
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
              มิเตอร์
            </Text>
            <Select
              mode="multiple"
              allowClear
              style={{ minWidth: 280 }}
              placeholder="เลือกมิเตอร์ (หลายเครื่องได้)"
              value={deviceIds}
              onChange={onDevicesChange}
              maxTagCount="responsive"
              options={meters.map((d) => ({
                value: d.id,
                label: `${d.name}${d.model ? ` · ${d.model}` : ''}`,
              }))}
              disabled={!authenticated || meters.length === 0 || mutation.isPending}
            />
          </div>
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
              ช่วงเวลา
            </Text>
            <RangePicker
              locale={beDatePickerLocale}
              value={range}
              onChange={(v) => onRangeChange(v as [Dayjs, Dayjs] | null)}
              allowClear={false}
              showTime={{ format: 'HH:00', showMinute: false, showSecond: false }}
              format="BBBB-MM-DD HH:00"
              disabled={mutation.isPending}
              maxDate={maxSelectableDay().endOf('day')}
              disabledDate={(current) => !current || !isHistoryDaySelectable(current)}
              disabledTime={(date) => disabledHistoryHours(date)}
              presets={[
                { label: '7 วัน', value: lastNDaysRange(7) },
                { label: '30 วัน', value: lastNDaysRange(30) },
              ]}
            />
          </div>
          <Button
            type="primary"
            icon={<ReloadOutlined />}
            loading={mutation.isPending}
            disabled={!authenticated || deviceIds.length === 0 || !range}
            onClick={onFetch}
          >
            ดึงข้อมูล
          </Button>
        </Space>

        {meters.length === 0 && authenticated ? (
          <Text type="secondary">ไม่พบอุปกรณ์มิเตอร์ในบัญชี</Text>
        ) : null}

        {fetchedAt == null && authenticated && meters.length > 0 ? (
          <Text type="secondary">เลือกมิเตอร์และช่วงเวลา แล้วกดดึงข้อมูล</Text>
        ) : null}

        {rows.length > 0 && range ? (
          <>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {series.map((s) => meterNameById[s.deviceId] ?? s.deviceId).join(' · ')}
              {fetchedAt
                ? ` · ดึงเมื่อ ${new Date(fetchedAt).toLocaleString('th-TH', {
                    timeZone: 'Asia/Bangkok',
                  })}`
                : ''}
              {' · '}
              {rows.length} {viewMode === 'hour' ? 'ชั่วโมง' : 'วัน'}
            </Text>

            {stats ? (
              <>
                <Space size="small" wrap style={{ width: '100%' }} align="center">
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    สถิติจาก {stats.count} {viewMode === 'hour' ? 'ชั่วโมง' : 'วัน'} ที่เลือก
                  </Text>
                  {selectedRowKeys.length < rows.length ? (
                    <Button
                      size="small"
                      type="link"
                      style={{ paddingInline: 0, height: 'auto', fontSize: 12 }}
                      onClick={() => setSelectedRowKeys(rows.map((r) => r.key))}
                    >
                      เลือกทั้งหมด
                    </Button>
                  ) : (
                    <Button
                      size="small"
                      type="link"
                      style={{ paddingInline: 0, height: 'auto', fontSize: 12 }}
                      onClick={() => setSelectedRowKeys([])}
                    >
                      ยกเลิกทั้งหมด
                    </Button>
                  )}
                </Space>
                <EnergyHistoryStatStrip
                  total={stats.total}
                  avg={stats.avg}
                  peak={stats.peak}
                  peakLabel={stats.peakLabel}
                  unitLabel={viewMode === 'hour' ? 'ชม.' : 'วัน'}
                />
              </>
            ) : (
              <Space size="small" wrap align="center">
                <Text type="secondary" style={{ fontSize: 12 }}>
                  ติ๊กแถวในตารางเพื่อดูสถิติ
                </Text>
                <Button
                  size="small"
                  type="link"
                  style={{ paddingInline: 0, height: 'auto', fontSize: 12 }}
                  onClick={() => setSelectedRowKeys(rows.map((r) => r.key))}
                >
                  เลือกทั้งหมด
                </Button>
              </Space>
            )}

            <Suspense
              fallback={
                <div style={{ textAlign: 'center', padding: 24 }}>
                  <Spin tip="กำลังโหลดกราฟ…" />
                </div>
              }
            >
              <EnergyHistoryChart
                rows={rows}
                series={windowedSeries}
                rangeStartDayMs={startOfSelectedDayMs(range[0])}
                rangeEndDayMs={startOfSelectedDayMs(range[1])}
                deviceIds={deviceIdsInSeries}
                deviceNameById={meterNameById}
                viewMode={viewMode}
                chartStyle={chartStyle}
                onChartStyleChange={setChartStyle}
              />
            </Suspense>

            <Text strong style={{ fontSize: 13, display: 'block' }}>
              ตารางรายละเอียด
            </Text>
            <div
              style={{
                border: `1px solid ${tokens.border}`,
                borderRadius: tokens.radius,
                overflow: 'hidden',
                background: tokens.surface,
              }}
            >
              <Table<PivotedHistoryRow>
                size="small"
                pagination={{ pageSize: viewMode === 'hour' ? 24 : 31, showSizeChanger: false }}
                scroll={{ x: 'max-content', y: 420 }}
                rowKey="key"
                dataSource={rows}
                columns={columns}
                rowSelection={{
                  selectedRowKeys,
                  onChange: setSelectedRowKeys,
                  preserveSelectedRowKeys: true,
                }}
              />
            </div>
          </>
        ) : fetchedAt != null ? (
          <Text type="secondary">ไม่มีข้อมูลในช่วงที่เลือก</Text>
        ) : null}
      </Space>
    </Card>
  );
}
