import { Alert, DatePicker, Form, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { bangkokMs } from '@/billing/cycle';
import type { BillingCycle, CycleTemplate } from '@/billing/types';
import { beDatePickerLocale } from '@/theme/dayjs';
import { bangkokDayjs } from '@/utils/dateFormat';

const { Text } = Typography;

type Props = {
  template: CycleTemplate;
  cycle: BillingCycle | null;
  onChange: (next: { template: CycleTemplate; cycle: BillingCycle }) => void;
};

function startOfDayMs(date: Dayjs): number {
  return bangkokMs(date.year(), date.month() + 1, date.date(), 0, 0);
}

function formatDay(ms: number): string {
  return bangkokDayjs(ms).format('D MMM BBBB');
}

function templateFromRange(startAt: number, _endAt: number): CycleTemplate {
  const s = bangkokDayjs(startAt);
  return {
    dayOfMonth: Math.min(28, s.date()),
    startHour: 0,
    startMinute: 0,
    endHour: 0,
    endMinute: 0,
  };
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

  const emit = (startAt: number, endAt: number) => {
    const nextStart = startOfDayMs(bangkokDayjs(startAt));
    let nextEnd = startOfDayMs(bangkokDayjs(endAt));
    if (nextEnd <= nextStart) {
      nextEnd = nextStart + 24 * 60 * 60 * 1000;
    }
    onChange({
      template: templateFromRange(nextStart, nextEnd),
      cycle: {
        ...cycle,
        id: `cycle-${nextStart}`,
        startAt: nextStart,
        endAt: nextEnd,
        status: cycle.status === 'completed' ? 'pending' : cycle.status,
      },
    });
  };

  return (
    <Form layout="vertical" style={{ marginTop: 0 }}>
      <Text strong>รอบบิล (วันเริ่ม และวันสิ้นสุด)</Text>
      <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
        ช่วงรายวัน [เริ่ม, สิ้น) · {formatDay(cycle.startAt)} → {formatDay(cycle.endAt)}
      </Text>

      <Form.Item label="วันเริ่มรอบ" style={{ marginBottom: 12 }}>
        <DatePicker
          allowClear={false}
          locale={beDatePickerLocale}
          format="D MMM BBBB"
          value={bangkokDayjs(cycle.startAt)}
          onChange={(d) => {
            if (!d) return;
            emit(startOfDayMs(d), cycle.endAt);
          }}
        />
      </Form.Item>

      <Form.Item label="วันสิ้นสุดรอบ (ไม่รวมวันนี้)" style={{ marginBottom: 0 }}>
        <DatePicker
          allowClear={false}
          locale={beDatePickerLocale}
          format="D MMM BBBB"
          value={bangkokDayjs(cycle.endAt)}
          onChange={(d) => {
            if (!d) return;
            emit(cycle.startAt, startOfDayMs(d));
          }}
        />
      </Form.Item>
    </Form>
  );
}
