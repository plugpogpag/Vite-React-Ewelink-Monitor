import { Select, Typography } from 'antd';
import { TARIFF_OPTIONS, type TariffId } from '@/billing/types';

const { Text } = Typography;

type Props = {
  value: TariffId;
  onChange: (tariffId: TariffId) => void;
};

export default function TariffSelector({ value, onChange }: Props) {
  return (
    <div>
      <Text strong>ประเภทมิเตอร์</Text>
      <Select
        style={{ width: '100%', marginTop: 8 }}
        options={TARIFF_OPTIONS.map(({ value: v, label }) => ({ value: v, label }))}
        value={value}
        showSearch
        optionFilterProp="label"
        onChange={onChange}
      />
    </div>
  );
}
