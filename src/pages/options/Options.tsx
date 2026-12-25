import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Select,
  Space,
  Tabs,
  Typography,
  message,
} from 'antd';
import SaveOutlined from '@ant-design/icons/es/icons/SaveOutlined';
import BillingHistory from '@/pages/billing/BillingHistory';
import BillingSettings from '@/pages/billing/BillingSettings';
import DailyKwhPanel from '@/pages/billing/DailyKwhPanel';
import EnergyImportPanel from '@/pages/billing/EnergyImportPanel';
import AboutPanel from '@/pages/options/AboutPanel';
import LanPanel from '@/pages/options/LanPanel';
import { getAppConfig, setAppConfig } from '@/utils/storage';
import type { EwelinkRegion } from '@/utils/ewelink';
import { getRedirectUri } from '@/utils/ewelink';
import { tokens } from '@/theme/theme';
import { OPTIONS_TAB_KEY, type OptionsTab } from '@/pages/options/optionsTabs';

const { Title, Paragraph, Text } = Typography;

// App ID เริ่มต้นจาก .env (VITE_EWELINK_APP_ID) — App Secret ยังให้ผู้ใช้กรอกเอง
const DEFAULT_APP_ID = import.meta.env.VITE_EWELINK_APP_ID ?? '';

type FormValues = {
  appId: string;
  appSecret: string;
  region: EwelinkRegion;
};

const TAB_ITEMS: { key: OptionsTab; label: string }[] = [
  { key: 'connect', label: 'เชื่อมต่อ' },
  { key: 'billing', label: 'ตั้งค่าบิล' },
  { key: 'energy', label: 'พลังงาน' },
  { key: 'history', label: 'ประวัติ' },
  { key: 'lan', label: 'LAN' },
  { key: 'about', label: 'เกี่ยวกับ' },
];

function ConnectPanel() {
  const [form] = Form.useForm<FormValues>();
  const [redirectUri] = useState(() => getRedirectUri());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getAppConfig().then((config) => {
      if (config) {
        form.setFieldsValue(config);
      } else {
        form.setFieldsValue({ appId: DEFAULT_APP_ID, region: 'as' });
      }
    });
  }, [form]);

  const onFinish = async (values: FormValues) => {
    setSaving(true);
    try {
      await setAppConfig({
        appId: values.appId.trim(),
        appSecret: values.appSecret.trim(),
        region: values.region,
      });
      message.success('บันทึกการตั้งค่าแล้ว');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        type="warning"
        showIcon
        message="Redirect URL ที่ต้องลงทะเบียนใน Developer Portal"
        description={
          <Text copyable style={{ fontSize: 12, wordBreak: 'break-all' }}>
            {redirectUri || 'กำลังโหลด...'}
          </Text>
        }
      />
      <Card>
        <Form form={form} layout="vertical" onFinish={onFinish}>
          <Form.Item
            name="appId"
            label="App ID"
            rules={[{ required: true, message: 'ใส่ App ID' }]}
          >
            <Input placeholder="EWELINK_APP_ID" autoComplete="off" />
          </Form.Item>
          <Form.Item
            name="appSecret"
            label="App Secret"
            rules={[{ required: true, message: 'ใส่ App Secret' }]}
          >
            <Input.Password placeholder="EWELINK_APP_SECRET" autoComplete="off" />
          </Form.Item>
          <Form.Item name="region" label="ภูมิภาค" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'as', label: 'Asia (as)' },
                { value: 'cn', label: 'China (cn)' },
                { value: 'us', label: 'US (us)' },
                { value: 'eu', label: 'EU (eu)' },
              ]}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>
            บันทึก
          </Button>
        </Form>
      </Card>
    </Space>
  );
}

export default function Options() {
  const [activeTab, setActiveTab] = useState<OptionsTab>('connect');

  useEffect(() => {
    const openRequested = (tab: OptionsTab | undefined) => {
      if (tab && TAB_ITEMS.some((t) => t.key === tab)) {
        setActiveTab(tab);
        void chrome.storage.local.remove(OPTIONS_TAB_KEY);
      }
    };
    // หน้านี้อาจเปิดค้างอยู่แล้วตอนกดปุ่มจาก popup หรือจากแท็บอื่นในหน้าเดียวกัน
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>) =>
      openRequested(changes[OPTIONS_TAB_KEY]?.newValue as OptionsTab | undefined);
    chrome.storage.onChanged.addListener(onChanged);
    void chrome.storage.local
      .get(OPTIONS_TAB_KEY)
      .then((result) => openRequested(result[OPTIONS_TAB_KEY] as OptionsTab | undefined));
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: 32 }}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <img
            src="/logo.svg"
            alt=""
            width={48}
            height={48}
            style={{ borderRadius: 12, flexShrink: 0 }}
          />
          <div>
            <Text style={{ color: tokens.brand.highlight, fontSize: 12, fontWeight: 600 }}>
              eWeLink Monitor
            </Text>
            <Title level={3} style={{ margin: '4px 0 8px', color: tokens.brand.primary }}>
              ตั้งค่า Extension
            </Title>
            <Paragraph type="secondary" style={{ marginBottom: 0 }}>
              สมัคร OAuth App ที่{' '}
              <a href="https://dev.ewelink.cc/" target="_blank" rel="noopener noreferrer">
                eWeLink Developer
              </a>{' '}
              แล้วตั้งค่าบิล · App Secret เก็บใน chrome.storage.local ของเครื่องคุณเท่านั้น
            </Paragraph>
          </div>
        </div>

        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as OptionsTab)}
          items={TAB_ITEMS.map(({ key, label }) => ({
            key,
            label,
            children:
              key === 'connect' ? (
                <ConnectPanel />
              ) : key === 'billing' ? (
                <BillingSettings />
              ) : key === 'energy' ? (
                <Space direction="vertical" size="large" style={{ width: '100%' }}>
                  <DailyKwhPanel />
                  <EnergyImportPanel />
                </Space>
              ) : key === 'history' ? (
                <BillingHistory />
              ) : key === 'lan' ? (
                <LanPanel />
              ) : key === 'about' ? (
                <AboutPanel />
              ) : null,
          }))}
        />
      </Space>
    </div>
  );
}
