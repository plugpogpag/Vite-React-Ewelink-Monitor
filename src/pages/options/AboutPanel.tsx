import { Card, Space, Tag, Typography } from 'antd';
import { tokens } from '@/theme/theme';
import { CURRENT_RELEASE, RELEASE_NOTES } from '@/pages/options/releaseNotes';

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
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Text style={{ color: tokens.brand.highlight, fontSize: 12, fontWeight: 600 }}>
            eWeLink Monitor
          </Text>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Title level={4} style={{ margin: 0, color: tokens.brand.primary }}>
              ประวัติรุ่น
            </Title>
            <Tag color="blue" style={{ margin: 0 }}>
              v{version}
            </Tag>
          </div>
          <Paragraph type="secondary" style={{ marginBottom: 0 }}>
            สิ่งที่เปลี่ยนในแต่ละเวอร์ชัน — รุ่นใหม่สุดอยู่บนสุด
          </Paragraph>
        </Space>
      </Card>

      {RELEASE_NOTES.map((note) => {
        const isCurrent = note.version === version;
        return (
          <Card key={note.version} size="small" styles={{ body: { padding: 16 } }}>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Title level={5} style={{ margin: 0, color: tokens.brand.primary }}>
                  {note.title}
                </Title>
                <Tag style={{ margin: 0 }}>v{note.version}</Tag>
                {isCurrent ? (
                  <Tag color="blue" style={{ margin: 0 }}>
                    ปัจจุบัน
                  </Tag>
                ) : null}
              </div>
              <ol style={{ margin: 0, paddingLeft: 24, listStyle: 'decimal' }}>
                {note.highlights.map((item) => (
                  <li key={item} style={{ padding: '4px 0' }}>
                    <Text>{item}</Text>
                  </li>
                ))}
              </ol>
            </Space>
          </Card>
        );
      })}
    </Space>
  );
}
