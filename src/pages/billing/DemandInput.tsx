import { InputNumber, Typography } from 'antd';
import { getDemandRate } from '@/billing/calculator';
import { formatNumber } from '@/billing/moneyFormat';
import type { TariffId } from '@/billing/types';

const { Text } = Typography;

type Props = {
  tariffId: TariffId;
  value?: number;
  onChange: (demandKwManual: number | undefined) => void;
};

export default function DemandInput({ tariffId, value, onChange }: Props) {
  const demandRate = getDemandRate(tariffId);

  return (
    <div>
      <Text strong>Demand สูงสุดรอบนี้ (kW)</Text>
      <div style={{ marginTop: 8 }}>
        <InputNumber
          min={0}
          step={0.01}
          precision={2}
          style={{ width: 160 }}
          placeholder="กิโลวัตต์"
          value={value}
          onChange={(v) => onChange(typeof v === 'number' ? v : undefined)}
        />
        <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>
          อัตรา Demand: {demandRate != null ? formatNumber(demandRate) : '—'} บาท/กW ·
          เป็นค่าประมาณ — ระบุใน PDF ด้วย
        </Text>
      </div>
    </div>
  );
}
