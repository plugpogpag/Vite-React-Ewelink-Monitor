import { Layout, Typography } from 'antd';
import type { ReactNode } from 'react';
import { tokens } from '@/theme/theme';

const { Header, Content } = Layout;
const { Text, Title } = Typography;

type Props = {
  title: string;
  subtitle?: string;
  extra?: ReactNode;
  children: ReactNode;
};

export default function AppShell({ title, subtitle, extra, children }: Props) {
  return (
    <Layout style={{ height: '100%', background: 'transparent' }}>
      <Header
        style={{
          height: 'auto',
          lineHeight: 1.35,
          padding: '12px 16px',
          background: `linear-gradient(120deg, ${tokens.brand.primary} 0%, ${tokens.brand.primaryMid} 70%, ${tokens.brand.highlight} 160%)`,
          borderBottom: `3px solid ${tokens.brand.accent}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <img
            src="/logo.svg"
            alt=""
            width={36}
            height={36}
            style={{
              flexShrink: 0,
              borderRadius: 10,
              boxShadow: '0 0 0 1px rgba(79,195,247,0.45)',
            }}
          />
          <div style={{ minWidth: 0 }}>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>
              eWeLink Monitor
            </Text>
            <Title level={5} style={{ margin: '2px 0 0', color: '#fff' }}>
              {title}
            </Title>
            {subtitle && (
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>{subtitle}</Text>
            )}
          </div>
        </div>
        {extra}
      </Header>
      <Content
        style={{
          padding: 16,
          overflow: 'auto',
          height: '100%',
        }}
      >
        {children}
      </Content>
    </Layout>
  );
}
