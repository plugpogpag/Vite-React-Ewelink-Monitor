import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AutoComplete,
  Button,
  Card,
  Form,
  Input,
  Segmented,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import SaveOutlined from '@ant-design/icons/es/icons/SaveOutlined';
import {
  DEFAULT_LAN_HOST,
  DEFAULT_LAN_PORT,
  agentBaseUrl,
  ensureAgentHostPermission,
  getDeviceCache,
  getLanSettings,
  isAllowedLanAgentHost,
  lanHealth,
  normalizeAgentHost,
  resolveAgentHost,
  setLanSettings,
  type CachedThing,
  type LanSettings,
  type TransportMode,
} from '@/utils/lanTransport';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

function base64Url(bytes: Uint8Array): string {
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  const base64 = btoa(bin);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function generateToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return base64Url(arr);
}

type AgentStatus = 'unknown' | 'need_token' | 'ok' | 'down';

export default function LanPanel() {
  const [form] = Form.useForm<Pick<LanSettings, 'mode' | 'token' | 'agentHost' | 'fallbackHost'>>();
  const watchedHost = Form.useWatch('agentHost', form);
  const [settings, setSettings] = useState<LanSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>('unknown');
  const [deviceIdInput, setDeviceIdInput] = useState('');
  const [deviceKeyInput, setDeviceKeyInput] = useState('');
  const [cache, setCache] = useState<CachedThing[]>([]);

  const manualKeyList = useMemo(() => {
    const keys = settings?.manualKeys ?? {};
    return Object.keys(keys).sort((a, b) => a.localeCompare(b));
  }, [settings?.manualKeys]);

  const cacheById = useMemo(() => {
    const map = new Map<string, CachedThing>();
    for (const thing of cache) map.set(thing.deviceid, thing);
    return map;
  }, [cache]);

  const deviceIdOptions = useMemo(
    () =>
      cache.map((thing) => ({
        value: thing.deviceid,
        label: thing.name && thing.name !== thing.deviceid
          ? `${thing.name} · ${thing.deviceid}`
          : thing.deviceid,
      })),
    [cache],
  );

  useEffect(() => {
    let mounted = true;
    void Promise.all([getLanSettings(), getDeviceCache()])
      .then(([next, things]) => {
        if (!mounted) return;
        setSettings(next);
        setCache(things);
        form.setFieldsValue({
          mode: next.mode,
          token: next.token,
          agentHost: next.agentHost,
          fallbackHost: next.fallbackHost,
        });
        setAgentStatus(next.token.trim() ? 'unknown' : 'need_token');
      })
      .catch(() => {
        /* noop */
      });
    return () => {
      mounted = false;
    };
  }, [form]);

  const [activeHost, setActiveHost] = useState<string | null>(null);

  const checkHealth = async (override?: LanSettings) => {
    const useSettings = override ?? settings;
    if (!useSettings) return;
    if (!useSettings.token.trim()) {
      setAgentStatus('need_token');
      return;
    }

    setChecking(true);
    try {
      const host = await resolveAgentHost(useSettings);
      const ok = await lanHealth({ ...useSettings, agentHost: host });
      setAgentStatus(ok ? 'ok' : 'down');
      setActiveHost(ok ? host : null);
    } catch {
      setAgentStatus('down');
      setActiveHost(null);
    } finally {
      setChecking(false);
    }
  };

  const onSave = async () => {
    const agentHost = normalizeAgentHost(form.getFieldValue('agentHost'));
    if (!isAllowedLanAgentHost(agentHost)) {
      await form.validateFields();
      return;
    }
    const fallbackRaw = String(form.getFieldValue('fallbackHost') ?? '').trim();
    const fallbackHost = fallbackRaw ? normalizeAgentHost(fallbackRaw) : '';
    if (fallbackHost && !isAllowedLanAgentHost(fallbackHost)) {
      await form.validateFields();
      return;
    }

    setSaving(true);
    try {
      await ensureAgentHostPermission({ agentHost, fallbackHost, agentPort: DEFAULT_LAN_PORT });
      const values = await form.validateFields();
      const next = await setLanSettings({
        mode: values.mode,
        agentHost,
        agentPort: DEFAULT_LAN_PORT,
        fallbackHost,
        token: values.token.trim(),
      });
      form.setFieldsValue({ agentHost, fallbackHost });
      setSettings(next);
      message.success('บันทึกการตั้งค่า LAN แล้ว');
      void checkHealth(next);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const onGenerateToken = async () => {
    setSaving(true);
    try {
      const token = generateToken(32);
      form.setFieldValue('token', token);
      const next = await setLanSettings({ token });
      setSettings(next);
      message.success('สร้าง token แล้ว');
      void checkHealth(next);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'สร้าง token ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const onAddManualKey = async () => {
    const deviceid = deviceIdInput.trim();
    const key = deviceKeyInput.trim();
    if (!deviceid || !key) {
      message.warning('ใส่ deviceid และ devicekey ให้ครบ');
      return;
    }
    if (!settings) return;

    setSaving(true);
    try {
      const nextKeys = { ...settings.manualKeys, [deviceid]: key };
      const next = await setLanSettings({ manualKeys: nextKeys });
      setSettings(next);
      setDeviceIdInput('');
      setDeviceKeyInput('');
      message.success('บันทึก devicekey แล้ว');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const onRemoveManualKey = async (deviceid: string) => {
    if (!settings) return;
    const nextKeys = { ...settings.manualKeys };
    delete nextKeys[deviceid];
    setSaving(true);
    try {
      const next = await setLanSettings({ manualKeys: nextKeys });
      setSettings(next);
      message.success('ลบ devicekey แล้ว');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const previewHost = normalizeAgentHost(watchedHost ?? settings?.agentHost);
  const baseUrl = agentBaseUrl({
    agentHost: previewHost,
    agentPort: DEFAULT_LAN_PORT,
  });

  const statusTag =
    agentStatus === 'need_token' ? (
      <Tag style={{ margin: 0 }}>ตั้งค่า token</Tag>
    ) : agentStatus === 'ok' ? (
      <Tag color="green" style={{ margin: 0 }}>
        เชื่อมแล้ว{activeHost ? ` · ${activeHost}` : ''}
      </Tag>
    ) : agentStatus === 'down' ? (
      <Tag color="red" style={{ margin: 0 }}>
        ไม่ได้เปิด
      </Tag>
    ) : (
      <Tag style={{ margin: 0 }}>ยังไม่ตรวจสอบ</Tag>
    );

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="โหมด LAN — agent บนเครื่องนี้หรือ Raspberry Pi ในวงบ้าน"
        description={
          <Space direction="vertical" size={4}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              ค่าเริ่มต้น <Text code>{DEFAULT_LAN_HOST}</Text> · ถ้า agent อยู่เครื่องอื่น ให้ bind LAN
              แล้วใส่ IP / ชื่อ <Text code>*.local</Text> ด้านล่าง — ติดตั้งดูที่{' '}
              <a
                href="https://github.com/plugpogpag/ewelink-lan-agent"
                target="_blank"
                rel="noopener noreferrer"
              >
                github.com/plugpogpag/ewelink-lan-agent
              </a>
            </Text>
            <Text copyable style={{ fontSize: 12 }}>
              Base URL: {baseUrl}
            </Text>
          </Space>
        }
      />

      <Card title="การเชื่อมต่อ LAN agent" styles={{ body: { padding: 16 } }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text strong style={{ color: tokens.brand.primary }}>
              สถานะ agent
            </Text>
            <Space size={8}>
              {statusTag}
              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={checking}
                onClick={() => void checkHealth()}
              >
                ตรวจสอบ
              </Button>
            </Space>
          </div>

          <Form form={form} layout="vertical">
            <Form.Item name="mode" label="โหมดขนส่ง" rules={[{ required: true }]}>
              <Segmented<TransportMode>
                options={[
                  { label: 'ออโต', value: 'auto' },
                  { label: 'cloud', value: 'cloud' },
                  { label: 'LAN', value: 'lan' },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="agentHost"
              label="โฮสต์ของ agent"
              rules={[
                {
                  validator: async (_, value: string | undefined) => {
                    if (!isAllowedLanAgentHost(value)) {
                      throw new Error(
                        'ใช้ 127.0.0.1, IP วงบ้าน, *.local หรือ Tailscale เท่านั้น',
                      );
                    }
                  },
                },
              ]}
              extra="เช่น 127.0.0.1"
            >
              <Input placeholder={DEFAULT_LAN_HOST} autoComplete="off" />
            </Form.Item>

            <Form.Item
              name="fallbackHost"
              label="โฮสต์สำรอง (Tailscale)"
              rules={[
                {
                  validator: async (_, value: string | undefined) => {
                    if ((value ?? '').trim() && !isAllowedLanAgentHost(value)) {
                      throw new Error('ใช้ IP Tailscale (100.x.y.z), *.ts.net หรือ IP วงบ้าน');
                    }
                  },
                },
              ]}
              extra="ไม่บังคับ — ถ้าโฮสต์หลักไม่ตอบใน 1.5 วินาที (เช่น อยู่นอกบ้าน) จะต่อผ่านโฮสต์นี้แทน"
            >
              <Input placeholder="เช่น 100.101.102.103 หรือ pi.tailnet-xxxx.ts.net" autoComplete="off" />
            </Form.Item>

            <Form.Item label="พอร์ตของ agent">
              <Text code>{DEFAULT_LAN_PORT}</Text>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                ใช้ได้เฉพาะ {DEFAULT_LAN_PORT} (ต้องตรงกับ agent และ manifest)
              </Text>
            </Form.Item>

            <Form.Item
              name="token"
              label="Token"
              rules={[{ required: true, message: 'ใส่ token (หรือกดสร้างใหม่)' }]}
            >
              <Input.Password placeholder="วาง token ที่ตั้งไว้ใน agent" autoComplete="off" />
            </Form.Item>

            <Space size={8}>
              <Button onClick={() => void onGenerateToken()} disabled={saving}>
                สร้าง token
              </Button>
              <Button
                type="primary"
                htmlType="button"
                icon={<SaveOutlined />}
                loading={saving}
                onClick={() => void onSave()}
              >
                บันทึก
              </Button>
            </Space>
          </Form>
        </Space>
      </Card>

      <Card title="Devicekey (ใส่เอง)" size="small" styles={{ body: { padding: 16 } }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Alert
            type="warning"
            showIcon
            style={{ fontSize: 12 }}
            message="จำเป็นสำหรับการสั่งงานผ่าน LAN"
            description="ใส่ deviceid และ devicekey ของอุปกรณ์ (manualKeys) — manual จะทับค่าที่แคชได้จาก cloud"
          />

          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <AutoComplete
              value={deviceIdInput}
              onChange={setDeviceIdInput}
              options={deviceIdOptions}
              placeholder="เลือกอุปกรณ์ หรือพิมพ์ deviceid"
              aria-label="เลือกอุปกรณ์ หรือพิมพ์ deviceid"
              filterOption={(input, option) => {
                const q = input.trim().toLowerCase();
                const value = String(option?.value ?? '').toLowerCase();
                const label = String(option?.label ?? '').toLowerCase();
                return value.includes(q) || label.includes(q);
              }}
              style={{ width: '100%' }}
            />
            <Input.Password
              value={deviceKeyInput}
              onChange={(e) => setDeviceKeyInput(e.target.value)}
              placeholder="devicekey"
              autoComplete="off"
            />
            <Button type="primary" onClick={() => void onAddManualKey()} loading={saving}>
              เพิ่ม/บันทึก
            </Button>
          </Space>

          {manualKeyList.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              ยังไม่มี manual devicekey
            </Text>
          ) : (
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              {manualKeyList.map((deviceid) => {
                const name = cacheById.get(deviceid)?.name?.trim();
                const label = name && name !== deviceid ? `${name} · ${deviceid}` : deviceid;
                return (
                  <div
                    key={deviceid}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 10px',
                      border: `1px solid ${tokens.border}`,
                      borderRadius: 10,
                    }}
                  >
                    <Text copyable={{ text: deviceid }} style={{ fontSize: 12, wordBreak: 'break-all' }}>
                      {label}
                    </Text>
                    <Button size="small" danger onClick={() => void onRemoveManualKey(deviceid)} loading={saving}>
                      ลบ
                    </Button>
                  </div>
                );
              })}
            </Space>
          )}
        </Space>
      </Card>
    </Space>
  );
}

