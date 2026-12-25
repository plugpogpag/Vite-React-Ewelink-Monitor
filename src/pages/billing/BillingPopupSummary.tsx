import { Button, Card, Space, Typography } from 'antd';
import FileTextOutlined from '@ant-design/icons/es/icons/FileTextOutlined';
import SettingOutlined from '@ant-design/icons/es/icons/SettingOutlined';
import { openOptionsTab } from '@/pages/options/optionsTabs';
import {
  useBillingCyclesQuery,
  useBillingProfileQuery,
  useBillingReportsQuery,
  useFtTableQuery,
} from '@/hooks/useBillingQuery';
import { tokens } from '@/theme/theme';
import { buildBillingSummaryLines } from './billingSummaryUtils';

const { Text } = Typography;

export default function BillingPopupSummary() {
  const { data: profile, isLoading: profileLoading } = useBillingProfileQuery();
  const { data: cycles = [], isLoading: cyclesLoading } = useBillingCyclesQuery();
  const { data: reports = {}, isLoading: reportsLoading } = useBillingReportsQuery();
  const { data: ftTable = {}, isLoading: ftLoading } = useFtTableQuery();

  const loading = profileLoading || cyclesLoading || reportsLoading || ftLoading;

  if (loading || !profile) {
    return (
      <Card
        size="small"
        styles={{ body: { padding: 12 } }}
        style={{ borderColor: tokens.border }}
      >
        <Text style={{ fontSize: 12 }}>กำลังโหลดสรุปบิล…</Text>
      </Card>
    );
  }

  const current = cycles.find((c) => c.status === 'pending') ?? cycles[0];

  if (!current) {
    return (
      <Card
        size="small"
        styles={{ body: { padding: 12 } }}
        style={{ borderColor: tokens.border }}
      >
        <Space direction="vertical" size={6} style={{ width: '100%' }}>
          <Text strong style={{ color: tokens.brand.primary }}>สรุปรอบบิล</Text>
          <Text style={{ fontSize: 12 }}>ยังไม่มีรอบบิล — ตั้งค่าที่ Options</Text>
          <Button
            size="small"
            icon={<SettingOutlined />}
            onClick={() => openOptionsTab('billing')}
          >
            ตั้งค่าบิล
          </Button>
        </Space>
      </Card>
    );
  }

  const { line, ftLine, forecastLine } = buildBillingSummaryLines(profile, current, reports[current.id], ftTable);

  return (
    <Card
      size="small"
      styles={{ body: { padding: 12 } }}
      style={{ borderColor: tokens.border }}
    >
      <Space direction="vertical" size={6} style={{ width: '100%' }}>
        <Text strong style={{ color: tokens.brand.primary }}>
          สรุปรอบบิล
        </Text>
        <Text style={{ fontSize: 12 }}>{line}</Text>
        {forecastLine ? (
          <Text strong style={{ fontSize: 12 }}>
            {forecastLine}
          </Text>
        ) : null}
        <Text type="secondary" style={{ fontSize: 12 }}>
          {ftLine}
        </Text>
        <Space wrap>
          <Button
            size="small"
            icon={<SettingOutlined />}
            onClick={() => openOptionsTab('billing')}
          >
            ตั้งค่าบิล
          </Button>
          <Button
            size="small"
            icon={<FileTextOutlined />}
            onClick={() => openOptionsTab('history')}
          >
            ประวัติ / PDF
          </Button>
        </Space>
      </Space>
    </Card>
  );
}
