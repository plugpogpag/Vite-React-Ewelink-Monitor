import { Card, List, Space, Tag, Typography } from 'antd';
import { tokens } from '@/theme/theme';
import { CURRENT_RELEASE } from '@/pages/options/releaseNotes';

const { Title, Paragraph, Text } = Typography;

function readExtensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return CURRENT_RELEASE.version;
  }
}

export default function AboutPanel() {
  const version = readExtensionVersion();

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card styles={{ body: { padding: 20 } }}>
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div>
            <Text style={{ color: tokens.brand.highlight, fontSize: 12, fontWeight: 600 }}>
              eWeLink Monitor
            </Text>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <Title level={4} style={{ margin: 0, color: tokens.brand.primary }}>
                {CURRENT_RELEASE.title}
              </Title>
              <Tag color="blue" style={{ margin: 0 }}>
                v{version}
              </Tag>
            </div>
          </div>

          <Paragraph type="secondary" style={{ marginBottom: 0 }}>
            สรุปสิ่งที่มีในเวอร์ชันนี้ — โฟกัสการเฝ้าดูอุปกรณ์แบบเรียลไทม์และการประมาณการบิล
          </Paragraph>

          <List
            size="small"
            dataSource={CURRENT_RELEASE.highlights}
            renderItem={(item) => (
              <List.Item style={{ border: 'none', padding: '6px 0' }}>
                <Text>{item}</Text>
              </List.Item>
            )}
          />
        </Space>
      </Card>
    </Space>
  );
}
