import { Button, Space, Typography } from 'antd';
import CalculatorOutlined from '@ant-design/icons/es/icons/CalculatorOutlined';
import SaveOutlined from '@ant-design/icons/es/icons/SaveOutlined';

const { Text, Title } = Typography;

type Props = {
  deviceCount: number;
  tariffId: string;
  ftLabel: string;
  saving: boolean;
  calcLoading: boolean;
  onSave: () => void;
  onRunBilling: () => void;
};

export default function BillingActions({
  deviceCount,
  tariffId,
  ftLabel,
  saving,
  calcLoading,
  onSave,
  onRunBilling,
}: Props) {
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div>
        <Title level={5} style={{ margin: 0 }}>
          สรุป
        </Title>
        <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
          เลือกแล้ว {deviceCount} เครื่อง · {tariffId} · Ft {ftLabel}
        </Text>
      </div>

      <Space direction="vertical" size="small" style={{ width: '100%' }}>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          loading={saving}
          onClick={onSave}
          block
        >
          บันทึกโปรไฟล์บิล
        </Button>
        <Button
          icon={<CalculatorOutlined />}
          loading={calcLoading}
          onClick={onRunBilling}
          block
        >
          ดึงหน่วย + คำนวณรอบนี้
        </Button>
      </Space>
    </Space>
  );
}
