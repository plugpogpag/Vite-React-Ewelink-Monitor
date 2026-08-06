import { Button, Space, Typography } from 'antd';
import LoginOutlined from '@ant-design/icons/es/icons/LoginOutlined';
import SettingOutlined from '@ant-design/icons/es/icons/SettingOutlined';
import { tokens } from '@/theme/theme';

const { Paragraph, Text, Title } = Typography;

type Props = {
  onLogin: () => void;
  loading: boolean;
  error: string | null;
};

export default function LoginView({ onLogin, loading, error }: Props) {
  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        textAlign: 'center',
      }}
    >
      <img
        src="/logo.svg"
        alt="eWeLink Monitor"
        width={64}
        height={64}
        style={{
          marginBottom: 16,
          borderRadius: 14,
          boxShadow: `0 0 16px rgba(79, 195, 247, 0.45)`,
        }}
      />
      <Title level={3} style={{ marginBottom: 8, color: tokens.brand.primary }}>
        eWeLink Monitor
      </Title>
      <Paragraph type="secondary" style={{ marginBottom: 24, maxWidth: 360 }}>
        เชื่อมต่อบัญชี eWeLink เพื่อดูสถานะอุปกรณ์ IoT แบบเรียลไทม์
      </Paragraph>
      <Space direction="vertical" size="middle" style={{ width: '100%', maxWidth: 320 }}>
        <Button
          type="primary"
          size="large"
          icon={<LoginOutlined />}
          loading={loading}
          onClick={onLogin}
          block
        >
          เข้าสู่ระบบด้วย eWeLink
        </Button>
        <Button
          icon={<SettingOutlined />}
          onClick={() => chrome.runtime.openOptionsPage()}
          block
        >
          ตั้งค่า App ID / Secret
        </Button>
        {error ? <Text type="danger">{error}</Text> : null}
      </Space>
    </div>
  );
}
