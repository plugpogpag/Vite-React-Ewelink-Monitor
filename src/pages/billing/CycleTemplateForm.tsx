import { Alert, DatePicker, Form, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { cycleEndMs, cycleStartMs, withCycleClockTimes } from '@/billing/cycle';
import { DEFAULT_CYCLE_TEMPLATE, type BillingCycle, type CycleTemplate } from '@/billing/types';
import { beDatePickerLocale } from '@/theme/dayjs';
import { bangkokDayjs } from '@/utils/dateFormat';

const { Text } = Typography;

type Props = {
  template: CycleTemplate;
  cycle: BillingCycle | null;
  onChange: (next: { template: CycleTemplate; cycle: BillingCycle }) => void;
};

function startOfCycleMs(date: Dayjs): number {
  return cycleStartMs(date.year(), date.month() + 1, date.date());
}

function endOfCycleMs(date: Dayjs): number {
  return cycleEndMs(date.year(), date.month() + 1, date.date());
}

function formatDay(ms: number): string {
  return bangkokDayjs(ms).format('D MMM BBBB HH:mm:ss');
}

function templateFromRange(startAt: number, _endAt: number): CycleTemplate {
  const s = bangkokDayjs(startAt);
  return { ...DEFAULT_CYCLE_TEMPLATE, dayOfMonth: Math.min(28, s.date()) };
}

export default function CycleTemplateForm({ template: _template, cycle, onChange }: Props) {
  if (!cycle) {
    return (
      <Alert
        type="warning"
        showIcon
        message="ยังไม่มีรอบบิล"
        description="บันทึกโปรไฟล์ครั้งหนึ่งเพื่อสร้างรอบ แล้วค่อยตั้งวันเริ่ม–สิ้นสุด"
      />
    );
  }

  const snapped = withCycleClockTimes(cycle);

  const emit = (startAt: number, endAt: number) => {
    const next = withCycleClockTimes({
      ...cycle,
      startAt: startOfCycleMs(bangkokDayjs(startAt)),
      endAt: endOfCycleMs(bangkokDayjs(endAt)),
    });
    onChange({
      template: templateFromRange(next.startAt, next.endAt),
      cycle: {
        ...next,
        status: cycle.status === 'completed' ? 'pending' : cycle.status,
      },
    });
  };

  return (
    <Form layout="vertical" style={{ marginTop: 0 }}>
      <Text strong>รอบบิล (วันเริ่ม และวันสิ้นสุด)</Text>
      <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
        รวมชั่วโมง 17:00-18:00 ของวันเริ่ม ถึง 16:00-17:00 ของวันสิ้นสุด ·{' '}
        {formatDay(snapped.startAt)} → {formatDay(snapped.endAt - 60 * 60 * 1000)}
      </Text>

      <Form.Item label="วันเริ่มรอบ (17:00-18:00)" style={{ marginBottom: 12 }}>
        <DatePicker
          allowClear={false}
          locale={beDatePickerLocale}
          format="D MMM BBBB HH:mm:ss"
          value={bangkokDayjs(snapped.startAt)}
          onChange={(d) => {
            if (!d) return;
            emit(startOfCycleMs(d), snapped.endAt);
          }}
        />
      </Form.Item>

      <Form.Item label="วันสิ้นสุดรอบ (16:00-17:00)" style={{ marginBottom: 0 }}>
        <DatePicker
          allowClear={false}
          locale={beDatePickerLocale}
          format="D MMM BBBB HH:mm:ss"
          value={bangkokDayjs(snapped.endAt - 60 * 60 * 1000)}
          onChange={(d) => {
            if (!d) return;
            emit(snapped.startAt, endOfCycleMs(d));
          }}
        />
      </Form.Item>
    </Form>
  );
}
