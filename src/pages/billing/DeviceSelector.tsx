import { Alert, Checkbox, Typography } from 'antd';

const { Text } = Typography;

export type DeviceOption = {
  id: string;
  name: string;
  /** True when thing params look like a power meter (POWCT / POW). */
  isMeter?: boolean;
  model?: string;
};

type Props = {
  devices: DeviceOption[];
  value: string[];
  onChange: (deviceIds: string[]) => void;
};

export default function DeviceSelector({ devices, value, onChange }: Props) {
  const meters = devices.filter((d) => d.isMeter);
  const others = devices.filter((d) => !d.isMeter);

  return (
    <div>
      <Text strong>อุปกรณ์ที่รวมในบิล</Text>
      <Alert
        style={{ marginTop: 8 }}
        type="info"
        showIcon
        message="เลือกได้เฉพาะเครื่องที่มีมิเตอร์ — สวิตช์ธรรมดาไม่มีข้อมูลหน่วยไฟ"
      />
      <Checkbox.Group
        style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}
        value={value}
        onChange={(ids) => onChange(ids as string[])}
      >
        {meters.map((d) => (
          <Checkbox key={d.id} value={d.id}>
            {d.name}
            <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
              มิเตอร์{d.model ? ` · ${d.model}` : ''}
            </Text>
          </Checkbox>
        ))}
        {others.map((d) => (
          // ที่เคยติ๊กไว้แล้วต้องเอาออกได้
          <Checkbox key={d.id} value={d.id} disabled={!value.includes(d.id)}>
            {d.name}
            <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
              ไม่มีมิเตอร์{d.model ? ` · ${d.model}` : ''}
            </Text>
          </Checkbox>
        ))}
      </Checkbox.Group>
      {devices.length === 0 ? (
        <Text type="secondary">ยังไม่มีรายการอุปกรณ์</Text>
      ) : null}
    </div>
  );
}

/** Detect energy-meter devices from CoolKit thing list params / model. */
export function isEnergyMeterDevice(device: {
  productModel?: string;
  params?: Record<string, unknown>;
}): boolean {
  const model = (device.productModel ?? '').toUpperCase();
  if (model.includes('POW') || model.includes('POWCT')) return true;
  const params = device.params ?? {};
  return (
    'dayKwh' in params ||
    'monthKwh' in params ||
    'getHoursKwh' in params ||
    'hundredDaysKwhData' in params ||
    'yesterdayKwh' in params
  );
}
