import { Card, Col, Row, Typography } from 'antd';
import { formatKwh } from '@/billing/moneyFormat';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

export default function EnergyHistoryStatStrip({
  total,
  avg,
  peak,
  peakLabel,
  unitLabel,
}: {
  total: number;
  avg: number;
  peak: number;
  peakLabel: string;
  unitLabel: string;
}) {
  const items = [
    { label: 'รวม', value: formatKwh(total), hint: 'kWh' },
    { label: 'เฉลี่ย', value: formatKwh(avg), hint: `kWh / ${unitLabel}` },
    { label: 'สูงสุด', value: formatKwh(peak), hint: peakLabel },
  ];
  return (
    <Row gutter={[8, 8]}>
      {items.map((item) => (
        <Col key={item.label} xs={24} sm={8}>
          <Card
            size="small"
            style={{ borderColor: tokens.border, textAlign: 'center' }}
            styles={{ body: { padding: '10px 8px' } }}
          >
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              {item.label}
            </Text>
            <Text
              strong
              style={{ fontSize: 18, lineHeight: 1.3, color: tokens.brand.primary }}
            >
              {item.value}
            </Text>
            <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
              {item.hint}
            </Text>
          </Card>
        </Col>
      ))}
    </Row>
  );
}
