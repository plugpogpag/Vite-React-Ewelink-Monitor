import {
  Alert,
  Button,
  DatePicker,
  InputNumber,
  Select,
  Space,
  Typography,
} from 'antd';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { monthKeyToMeaParam } from '@/billing/fetchMeaFt';
import { describeFtMonthForCycle, ftMonthKeyForCycle } from '@/billing/ftMonth';
import type { BillingCycle, BillingProfile } from '@/billing/types';
import { currentFtMonthKey } from '@/billing/types';
import dayjs, { beDatePickerLocale } from '@/theme/dayjs';
import { formatMonthKeyBE } from '@/utils/dateFormat';
import { tokens } from '@/theme/theme';
import { billingFtMonthKey } from './billingSettingsUtils';

const { Text } = Typography;

type Props = {
  profile: BillingProfile;
  pendingCycle: BillingCycle | null;
  ftLabel: string;
  ftLoading: boolean;
  onProfileChange: (profile: BillingProfile) => void;
  onRefreshFt: () => void;
};

export default function FtSettingsPanel({
  profile,
  pendingCycle,
  ftLabel,
  ftLoading,
  onProfileChange,
  onRefreshFt,
}: Props) {
  const effectiveFtMonth = billingFtMonthKey(profile, pendingCycle);
  const ftMode = profile.ftMonthMode ?? 'cycle-end';

  return (
    <div>
      <Text strong>ค่า Ft ของประเภทที่เลือก</Text>
      <div style={{ marginTop: 8, color: tokens.brand.primary, fontWeight: 600 }}>
        {ftLabel}
      </div>

      <Alert
        style={{ marginTop: 8 }}
        type="success"
        showIcon
        message={
          pendingCycle
            ? describeFtMonthForCycle(pendingCycle)
            : `ใช้ Ft เดือน ${formatMonthKeyBE(effectiveFtMonth)}`
        }
        description={
          ftMode === 'cycle-end'
            ? 'โหมดอัตโนมัติ: ตอนคำนวณดึง Ft ตามเดือนวันสิ้นรอบ (จดมิเตอร์) และรีเฟรชจาก กฟน. ทุกวัน'
            : `โหมดล็อกเดือน: ใช้ ${formatMonthKeyBE(profile.ftMonthKey)} ทุกครั้งที่คำนวณ`
        }
      />

      <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
        API กฟน. (ค.ศ. ภายใน):{' '}
        <a
          href={`https://www.mea.or.th/ft-month-select?month=${encodeURIComponent(monthKeyToMeaParam(effectiveFtMonth))}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          กฟน. Ft เดือน {formatMonthKeyBE(effectiveFtMonth)}
        </a>
        {' '}(สตางค์ → บาท/หน่วย)
      </Text>

      <Space style={{ marginTop: 8 }} wrap>
        <Select
          style={{ width: 220 }}
          value={ftMode}
          options={[
            { value: 'cycle-end', label: 'อัตโนมัติตามวันสิ้นรอบ' },
            { value: 'fixed', label: 'ล็อกเดือนที่เลือก' },
          ]}
          onChange={(ftMonthMode: 'cycle-end' | 'fixed') => {
            onProfileChange({ ...profile, ftMonthMode });
          }}
        />
        <DatePicker
          picker="month"
          allowClear={false}
          disabled={ftMode === 'cycle-end'}
          locale={beDatePickerLocale}
          format="MMM BBBB"
          value={dayjs(`${(ftMode === 'cycle-end' ? effectiveFtMonth : profile.ftMonthKey)}-01T12:00:00+07:00`)}
          onChange={(d) => {
            if (!d) return;
            onProfileChange({
              ...profile,
              ftMonthKey: d.format('YYYY-MM'),
              ftMonthMode: 'fixed',
            });
          }}
        />
        <Button icon={<ReloadOutlined />} loading={ftLoading} onClick={onRefreshFt}>
          ดึง Ft จาก กฟน.
        </Button>
        <InputNumber
          min={0}
          step={0.01}
          precision={2}
          placeholder="Ft มือ (บาท/หน่วย)"
          value={profile.ftManualBahtPerKwh}
          onChange={(v) => {
            onProfileChange({
              ...profile,
              ftManualBahtPerKwh: typeof v === 'number' ? v : undefined,
            });
          }}
        />
        <Button
          type="link"
          onClick={() => {
            onProfileChange({
              ...profile,
              ftMonthMode: 'cycle-end',
              ftMonthKey: pendingCycle
                ? ftMonthKeyForCycle(pendingCycle)
                : currentFtMonthKey(),
            });
          }}
        >
          กลับโหมดอัตโนมัติ
        </Button>
      </Space>
    </div>
  );
}
