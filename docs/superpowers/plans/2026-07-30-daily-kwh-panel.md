# Daily Kwh Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แทนที่แผงประวัติหน่วยรายชั่วโมงบน Options ด้วยแผงรายวัน — เลือกมิเตอร์ + ช่วงวันอิสระ ดึง `hundredDaysKwhData` แสดงตารางไม่มีคอลัมน์ชม.

**Architecture:** Pure helpers ใน `dailyKwhRows.ts` (build + filter) แยกจาก UI; แผง `DailyKwhPanel` เขียนทับ `HoursKwhPanel` และเรียก `requestHundredDaysKwh` + `parseHundredDaysKwhData` ที่มีอยู่แล้ว; ไม่แตะ billing aggregate / cycle close.

**Tech Stack:** React 19, TypeScript, Ant Design 6 (`DatePicker.RangePicker`, `Table`, `Select`), dayjs (`beDatePickerLocale`), Vitest, existing CoolKit WS helpers.

## Global Constraints

- Spec: [`docs/superpowers/specs/2026-07-30-daily-kwh-panel-design.md`](../specs/2026-07-30-daily-kwh-panel-design.md)
- โซนเวลา: `Asia/Bangkok`; ช่วงวัน inclusive ทั้งวันปฏิทิน
- แหล่งข้อมูล: `hundredDaysKwhData` เท่านั้น (~100 วัน)
- ไม่ผูกรอบบิล; preset แค่ `7 วัน` / `30 วัน`; ไม่ skeleton; ไม่ size changer
- ใช้ `tokens` จาก `@/theme/theme` — ไม่เพิ่ม design token
- อย่าลบ `requestHoursKwh` / `hoursKwhRows` / `aggregate` hourly path
- ข้อความ UI ภาษาไทย
- Repo นี้อาจไม่มี `.git` — ข้าม commit steps ถ้า `git status` ล้มเหลว

## File map

| ไฟล์ | หน้าที่ |
|------|---------|
| `src/billing/dailyKwhRows.ts` | `DailyKwhRow`, `buildDailyKwhRows`, `filterDailyKwhRowsByDateRange` |
| `src/billing/dailyKwhRows.test.ts` | unit tests |
| `src/pages/billing/DailyKwhPanel.tsx` | UI แผง (แทน HoursKwhPanel) |
| `src/pages/options/index.tsx` | lazy import ชี้ไฟล์ใหม่ |
| ลบ | `src/pages/billing/HoursKwhPanel.tsx` หลังมี DailyKwhPanel |

---

### Task 1: `dailyKwhRows` domain helpers

**Files:**
- Create: `src/billing/dailyKwhRows.ts`
- Test: `src/billing/dailyKwhRows.test.ts`
- Reuse: `bangkokYmd` from `src/billing/prorateDaily.ts`, `bangkokMs` from `src/billing/cycle.ts`

**Interfaces:**
- Consumes: `bangkokYmd(ms)`, `bangkokMs(y, m, d, h, min)`, `number[]` จาก `parseHundredDaysKwhData`
- Produces:
  - `type DailyKwhRow = { key: string; dayStartMs: number; date: string; consumption: number }`
  - `buildDailyKwhRows(dailyKwh: number[], asOfMs?: number): DailyKwhRow[]`
  - `filterDailyKwhRowsByDateRange(rows: DailyKwhRow[], rangeStartDayMs: number, rangeEndDayMs: number): DailyKwhRow[]`

- [x] **Step 1: Write the failing test**
- [x] **Step 2: Run test to verify it fails**
- [x] **Step 3: Write minimal implementation**
- [x] **Step 4: Run test to verify it passes**
- [x] **Step 5: Commit** (ข้าม — ไม่มี git ใน workspace)

```ts
import { describe, expect, it } from 'vitest';
import { buildDailyKwhRows, filterDailyKwhRowsByDateRange } from './dailyKwhRows';
import { bangkokMs } from './cycle';

describe('buildDailyKwhRows', () => {
  it('maps newest-first API order to oldest-first rows with YYYY/MM/DD', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 18);
    const rows = buildDailyKwhRows([2.87, 7.81, 6.36], asOf);

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      date: '2026/07/28',
      consumption: 6.36,
    });
    expect(rows[1]).toMatchObject({
      date: '2026/07/29',
      consumption: 7.81,
    });
    expect(rows[2]).toMatchObject({
      date: '2026/07/30',
      consumption: 2.87,
    });
    expect(rows[2]!.dayStartMs).toBe(bangkokMs(2026, 7, 30, 0, 0));
  });

  it('crosses month boundary', () => {
    const asOf = bangkokMs(2026, 7, 1, 8, 0);
    const rows = buildDailyKwhRows([1, 2], asOf);
    expect(rows[0]).toMatchObject({ date: '2026/06/30', consumption: 2 });
    expect(rows[1]).toMatchObject({ date: '2026/07/01', consumption: 1 });
  });
});

describe('filterDailyKwhRowsByDateRange', () => {
  it('includes both range ends (calendar days)', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 0);
    const rows = buildDailyKwhRows([1, 2, 3, 4, 5], asOf);
    const start = bangkokMs(2026, 7, 27, 0, 0);
    const end = bangkokMs(2026, 7, 29, 0, 0);
    const filtered = filterDailyKwhRowsByDateRange(rows, start, end);
    expect(filtered.map((r) => r.date)).toEqual([
      '2026/07/27',
      '2026/07/28',
      '2026/07/29',
    ]);
  });

  it('returns empty when end day is before start day', () => {
    const asOf = bangkokMs(2026, 7, 30, 12, 0);
    const rows = buildDailyKwhRows([1, 2], asOf);
    expect(
      filterDailyKwhRowsByDateRange(
        rows,
        bangkokMs(2026, 7, 30, 0, 0),
        bangkokMs(2026, 7, 29, 0, 0),
      ),
    ).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/billing/dailyKwhRows.test.ts`

Expected: FAIL (module not found / cannot resolve)

- [ ] **Step 3: Write minimal implementation**

Create `src/billing/dailyKwhRows.ts`:

```ts
import { bangkokMs } from './cycle';
import { bangkokYmd } from './prorateDaily';

const DAY_MS = 24 * 60 * 60 * 1000;

export type DailyKwhRow = {
  key: string;
  /** Start of calendar day Asia/Bangkok (ms). */
  dayStartMs: number;
  /** `YYYY/MM/DD` (Gregorian, eWeLink-style) */
  date: string;
  consumption: number;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function startOfBangkokDayMs(asOfMs: number): number {
  const { y, m, d } = bangkokYmd(asOfMs);
  return bangkokMs(y, m, d, 0, 0);
}

/**
 * Map newest-first daily kWh (API order, index 0 = today) to table rows oldest → newest.
 */
export function buildDailyKwhRows(
  dailyKwh: number[],
  asOfMs = Date.now(),
): DailyKwhRow[] {
  if (dailyKwh.length === 0) return [];

  const day0 = startOfBangkokDayMs(asOfMs);
  const newestFirst: DailyKwhRow[] = [];

  for (let i = 0; i < dailyKwh.length; i += 1) {
    const dayStartMs = day0 - i * DAY_MS;
    const { y, m, d } = bangkokYmd(dayStartMs);
    newestFirst.push({
      key: `${dayStartMs}`,
      dayStartMs,
      date: `${y}/${pad2(m)}/${pad2(d)}`,
      consumption: dailyKwh[i]!,
    });
  }

  return newestFirst.reverse();
}

/**
 * Keep days whose dayStartMs is in inclusive [rangeStartDayMs, rangeEndDayMs]
 * (both ends = start-of-day Bangkok ms).
 */
export function filterDailyKwhRowsByDateRange(
  rows: DailyKwhRow[],
  rangeStartDayMs: number,
  rangeEndDayMs: number,
): DailyKwhRow[] {
  if (rangeEndDayMs < rangeStartDayMs) return [];
  return rows.filter(
    (r) => r.dayStartMs >= rangeStartDayMs && r.dayStartMs <= rangeEndDayMs,
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/billing/dailyKwhRows.test.ts`

Expected: PASS

- [ ] **Step 5: Commit** (ข้ามถ้าไม่มี git)

```bash
git add src/billing/dailyKwhRows.ts src/billing/dailyKwhRows.test.ts
git commit -m "$(cat <<'EOF'
feat: add daily kWh row builders for history panel

EOF
)"
```

---

### Task 2: `DailyKwhPanel` UI + wire Options

**Files:**
- Create: `src/pages/billing/DailyKwhPanel.tsx`
- Modify: `src/pages/options/index.tsx`
- Delete: `src/pages/billing/HoursKwhPanel.tsx`
- Consumes: Task 1 exports, `parseHundredDaysKwhData`, `requestHundredDaysKwh`, `resolveDeviceApikeys`, auth/device hooks, `beDatePickerLocale`, `tokens`, `formatKwh`, `isEnergyMeterDevice`

**Interfaces:**
- Consumes: `buildDailyKwhRows`, `filterDailyKwhRowsByDateRange`, `DailyKwhRow`
- Produces: default export React component used by Options

- [ ] **Step 1: Create `DailyKwhPanel.tsx`**

```tsx
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Select,
  Space,
  Table,
  Typography,
  message,
} from 'antd';
import type { Dayjs } from 'dayjs';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import {
  buildDailyKwhRows,
  filterDailyKwhRowsByDateRange,
  type DailyKwhRow,
} from '@/billing/dailyKwhRows';
import { parseHundredDaysKwhData } from '@/billing/parseHundredDays';
import { formatKwh } from '@/billing/moneyFormat';
import { requestHundredDaysKwh, resolveDeviceApikeys } from '@/utils/api';
import { useAuthStatusQuery, useFamiliesQuery } from '@/hooks/useAuthQuery';
import { useDevicesQuery } from '@/hooks/useDevicesQuery';
import dayjs, { beDatePickerLocale } from '@/theme/dayjs';
import { bangkokDayjs } from '@/utils/dateFormat';
import { bangkokMs } from '@/billing/cycle';
import { bangkokYmd } from '@/billing/prorateDaily';
import { tokens } from '@/theme/theme';
import { isEnergyMeterDevice } from './DeviceSelector';

const { Text } = Typography;
const { RangePicker } = DatePicker;

function extractNestedString(payload: unknown, key: string): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const direct = obj[key];
  if (typeof direct === 'string' && direct.length >= 3) return direct;
  for (const nestKey of ['params', 'config'] as const) {
    const nest = obj[nestKey];
    if (nest && typeof nest === 'object') {
      const v = (nest as Record<string, unknown>)[key];
      if (typeof v === 'string' && v.length >= 3) return v;
    }
  }
  return null;
}

function startOfSelectedDayMs(d: Dayjs): number {
  const { y, m, d: day } = bangkokYmd(d.valueOf());
  return bangkokMs(y, m, day, 0, 0);
}

function defaultRange(): [Dayjs, Dayjs] {
  const end = bangkokDayjs(Date.now()).startOf('day');
  const start = end.subtract(29, 'day');
  return [start, end];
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
        })),
    [deviceList],
  );

  const [deviceId, setDeviceId] = useState<string | undefined>();
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(() => defaultRange());
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<DailyKwhRow[]>([]);
  const [rawCount, setRawCount] = useState(0);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [coverageNote, setCoverageNote] = useState<string | null>(null);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (!deviceId && meters.length === 1) {
      setDeviceId(meters[0]!.id);
    }
  }, [deviceId, meters]);

  const total = useMemo(
    () => rows.reduce((acc, r) => acc + r.consumption, 0),
    [rows],
  );

  const onFetch = async () => {
    if (!deviceId) {
      message.warning('เลือกมิเตอร์ก่อน');
      return;
    }
    if (!range?.[0] || !range[1]) {
      message.warning('เลือกช่วงวันก่อน');
      return;
    }

    setLoading(true);
    try {
      const apikeys = await resolveDeviceApikeys([deviceId]);
      const apikey = apikeys[deviceId];
      if (!apikey) {
        throw new Error('ไม่พบ apikey ของอุปกรณ์');
      }

      const asOf = Date.now();
      const payload = await requestHundredDaysKwh(deviceId, apikey);
      const hex = extractNestedString(payload, 'hundredDaysKwhData');
      if (!hex) {
        throw new Error('อุปกรณ์ไม่คืน hundredDaysKwhData');
      }

      const daily = parseHundredDaysKwhData(hex);
      const allRows = buildDailyKwhRows(daily, asOf);
      const rangeStart = startOfSelectedDayMs(range[0]);
      const rangeEnd = startOfSelectedDayMs(range[1]);
      const filtered = filterDailyKwhRowsByDateRange(allRows, rangeStart, rangeEnd);

      setRawCount(allRows.length);
      setRows(filtered);
      setFetchedAt(asOf);
      setDeviceLabel(meters.find((d) => d.id === deviceId)?.name ?? deviceId);
      setHasFetched(true);

      const oldestAvailable = allRows[0]?.dayStartMs;
      if (oldestAvailable != null && rangeStart < oldestAvailable) {
        setCoverageNote(
          `อุปกรณ์เก็บรายวันย้อนหลังได้ประมาณ ${allRows.length} วัน — แสดงเฉพาะวันที่ยังมีข้อมูล`,
        );
      } else if (filtered.length === 0) {
        setCoverageNote('ไม่มีวันในช่วงที่เลือก (ตรวจช่วงวันหรือดึงใหม่อีกครั้ง)');
      } else {
        setCoverageNote(null);
      }

      message.success(
        filtered.length > 0
          ? `แสดง ${filtered.length} วัน (จาก ${allRows.length} วันที่ดึงได้)`
          : 'ดึงข้อมูลได้ แต่ไม่มีวันในช่วงที่เลือก',
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'ดึงประวัติหน่วยไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      title="ประวัติหน่วยรายวัน"
      styles={{ body: { paddingTop: 12 } }}
      style={{ borderColor: tokens.border }}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          message="ดูหน่วยรายวันตามช่วงที่เลือก"
          description="POWCT เก็บรายวันย้อนหลังได้ประมาณ 100 วันจากตอนกดดึง"
        />

        {!authenticated ? (
          <Alert type="warning" showIcon message="ล็อกอิน eWeLink จาก popup ก่อน" />
        ) : null}

        <Space wrap style={{ width: '100%' }} align="end">
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
              มิเตอร์
            </Text>
            <Select
              style={{ minWidth: 260 }}
              placeholder="เลือกมิเตอร์ (POWCT)"
              value={deviceId}
              onChange={setDeviceId}
              options={meters.map((d) => ({
                value: d.id,
                label: `${d.name}${d.model ? ` · ${d.model}` : ''}`,
              }))}
              disabled={!authenticated || meters.length === 0}
            />
          </div>
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
              ช่วงวัน
            </Text>
            <RangePicker
              locale={beDatePickerLocale}
              value={range}
              onChange={(v) => setRange(v as [Dayjs, Dayjs] | null)}
              allowClear={false}
              presets={[
                {
                  label: '7 วัน',
                  value: () => {
                    const end = bangkokDayjs(Date.now()).startOf('day');
                    return [end.subtract(6, 'day'), end];
                  },
                },
                {
                  label: '30 วัน',
                  value: () => {
                    const end = bangkokDayjs(Date.now()).startOf('day');
                    return [end.subtract(29, 'day'), end];
                  },
                },
              ]}
            />
          </div>
          <Button
            type="primary"
            icon={<ReloadOutlined />}
            loading={loading}
            disabled={!authenticated || !deviceId || !range}
            onClick={() => void onFetch()}
          >
            ดึงข้อมูล
          </Button>
        </Space>

        {meters.length === 0 && authenticated ? (
          <Text type="secondary">ไม่พบอุปกรณ์มิเตอร์ในบัญชี</Text>
        ) : null}

        {coverageNote ? (
          <Alert type="warning" showIcon message={coverageNote} />
        ) : null}

        {!hasFetched && authenticated && meters.length > 0 ? (
          <Text type="secondary">เลือกมิเตอร์และช่วงวัน แล้วกดดึงข้อมูล</Text>
        ) : null}

        {rows.length > 0 ? (
          <>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {deviceLabel}
              {fetchedAt
                ? ` · ดึงเมื่อ ${new Date(fetchedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}`
                : ''}
              {' · '}
              รวม {formatKwh(total)} หน่วย / {rows.length} วัน
              {rawCount > rows.length ? ` (ตัดจาก ${rawCount} วันที่อุปกรณ์ส่งมา)` : ''}
            </Text>
            <div
              style={{
                border: `1px solid ${tokens.border}`,
                borderRadius: tokens.radius,
                overflow: 'hidden',
                background: tokens.surface,
              }}
            >
              <Table<DailyKwhRow>
                size="small"
                pagination={{ pageSize: 31 }}
                scroll={{ y: 420 }}
                rowKey="key"
                dataSource={rows}
                columns={[
                  {
                    title: 'วันที่',
                    dataIndex: 'date',
                    width: 140,
                    render: (v: string) => (
                      <Text
                        style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        }}
                      >
                        {v}
                      </Text>
                    ),
                  },
                  {
                    title: 'หน่วย (kWh)',
                    dataIndex: 'consumption',
                    align: 'right',
                    render: (v: number) => (
                      <Text
                        style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        }}
                      >
                        {v.toFixed(2)}
                      </Text>
                    ),
                  },
                ]}
              />
            </div>
          </>
        ) : null}
      </Space>
    </Card>
  );
}
```

Note: ถ้า Ant Design 6 `presets[].value` ไม่รับ function ให้ใช้ค่า `[Dayjs, Dayjs]` คงที่ตอน render แทน (คำนวณจาก `Date.now()` ใน render)

- [ ] **Step 2: Wire Options + delete old panel**

In `src/pages/options/index.tsx`:

- Change lazy import from `@/pages/billing/HoursKwhPanel` to `@/pages/billing/DailyKwhPanel`
- Rename component usage `<HoursKwhPanel />` → `<DailyKwhPanel />`
- Delete `src/pages/billing/HoursKwhPanel.tsx`

- [ ] **Step 3: Typecheck / unit tests**

Run:

```bash
npm test -- src/billing/dailyKwhRows.test.ts
npx tsc --noEmit
```

Expected: tests PASS; tsc clean (หรือไม่มี error จากไฟล์ใหม่)

- [ ] **Step 4: Manual smoke (ถ้ามี extension โหลดได้)**

1. เปิด Options หลังล็อกอิน — เห็นหัว “ประวัติหน่วยรายวัน”
2. ไม่มีตัวเลือกรอบบิล
3. Preset 7/30 เปลี่ยนช่วงวัน
4. ดึงข้อมูล → ตารางมีแค่ วันที่ + หน่วย
5. ไม่มีคอลัมน์ time

- [ ] **Step 5: Commit** (ข้ามถ้าไม่มี git)

```bash
git add src/pages/billing/DailyKwhPanel.tsx src/pages/options/index.tsx
git rm src/pages/billing/HoursKwhPanel.tsx
git commit -m "$(cat <<'EOF'
feat: replace hourly kWh panel with daily range panel

EOF
)"
```

---

## Spec coverage self-check

| Spec requirement | Task |
|------------------|------|
| hundredDaysKwhData + no hours column | Task 2 |
| Independent date range + presets 7/30 | Task 2 |
| Default 30-day inclusive | Task 2 `defaultRange` |
| Labels, empty, single coverage Alert, button loading | Task 2 |
| build/filter helpers + tests | Task 1 |
| Don't break aggregate hourly | Task 2 (no deletes of those modules) |
| Ponytail cuts (no “ทั้งที่มี”, no skeleton, no size changer, no sum export) | Task 1–2 |

## Placeholder scan

ไม่มี TBD / “implement later” ในขั้นตอนด้านบน
