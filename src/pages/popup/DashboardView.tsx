import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Row,
  Segmented,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import LogoutOutlined from '@ant-design/icons/es/icons/LogoutOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import SettingOutlined from '@ant-design/icons/es/icons/SettingOutlined';
import { useQueryClient } from '@tanstack/react-query';
import AppShell from '@/components/AppShell';
import DeviceCard from '@/components/DeviceCard';
import { useFamiliesQuery } from '@/hooks/useAuthQuery';
import { useDevicesQuery } from '@/hooks/useDevicesQuery';
import { useDeviceStatusesFromDevices } from '@/hooks/useDeviceStatusesFromDevices';
import { useDeviceRealtimeSync } from '@/hooks/useDeviceRealtimeSync';
import { queryKeys } from '@/hooks/queryKeys';
import { useLanTransport } from '@/hooks/useLanTransport';
import { logout } from '@/utils/api';
import { SessionExpiredError } from '@/utils/ewelink';
import { classifyDevice } from '@/utils/deviceKind';
import { pickDeviceSource } from '@/utils/lanTransport';
import { clearWsTraffic } from '@/utils/ewelinkWsTraffic';
import { tokens } from '@/theme/theme';
import WsMonitorPanel from '@/pages/popup/WsMonitorPanel';

const BillingPopupSummary = lazy(() => import('@/pages/billing/BillingPopupSummary'));
const ImportReminder = lazy(() => import('@/pages/billing/ImportReminder'));

const { Text } = Typography;

type PopupTab = 'devices' | 'billing' | 'monitor';

function BillingTabFallback() {
  return (
    <div style={{ textAlign: 'center', padding: 24 }}>
      <Spin tip="กำลังโหลดสรุปบิล…" />
    </div>
  );
}

type Props = {
  onLogin: () => void;
  loginLoading: boolean;
  loginError: string | null;
};

export default function DashboardView({ onLogin, loginLoading, loginError }: Props) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<PopupTab>('devices');
  const { settings, snapshots, agentOk, wsState, setMode } = useLanTransport(tab !== 'billing');
  const mode = settings?.mode ?? 'auto';
  const monitorSource = mode === 'lan' ? 'lan' : 'cloud';
  const {
    data: families = [],
    isLoading: familiesLoading,
    error: familiesError,
    refetch: refetchFamilies,
  } = useFamiliesQuery(true);
  const [familyId, setFamilyId] = useState<string | undefined>();

  const activeFamilyId = familyId ?? families[0]?.id;

  const {
    data: devices = [],
    isLoading: devicesLoading,
    isFetching: devicesFetching,
    error: devicesError,
    refetch: refetchDevices,
  } = useDevicesQuery(activeFamilyId);

  const { data: statusMap = {}, dataUpdatedAt: statusesUpdatedAt } =
    useDeviceStatusesFromDevices(devices);

  const statusDeviceIds = useMemo(
    () => devices.map((d) => d.itemData.deviceid),
    [devices],
  );

  const onlineCount = devices.filter((d) => {
    const id = d.itemData.deviceid;
    const snapshot = snapshots[id];
    const source = pickDeviceSource(mode, snapshot);
    const online =
      source === 'lan'
        ? Boolean(snapshot?.online)
        : (statusMap[id]?.online ?? d.itemData.online);
    return online === true;
  }).length;

  const handleLogout = async () => {
    await logout();
    // clear() ไม่แจ้งหน้าที่เปิดอยู่ — ต้องตั้งสถานะเองให้สลับไปหน้าล็อกอิน แล้วค่อยลบข้อมูลที่เหลือ
    queryClient.setQueryData(queryKeys.auth(), { authenticated: false });
    queryClient.removeQueries({ predicate: (q) => q.queryKey[1] !== queryKeys.auth()[1] });
  };

  const loadError = familiesError ?? devicesError;
  const sessionExpired = [familiesError, devicesError].some((e) => e instanceof SessionExpiredError);

  const handleRefresh = () => {
    if (familiesError) void refetchFamilies();
    void refetchDevices();
  };

  const listLoading = mode === 'lan' ? devicesLoading : familiesLoading || devicesLoading;
  const listFetching = devicesFetching;

  const prevMonitorSource = useRef<typeof monitorSource | undefined>(undefined);
  useEffect(() => {
    if (prevMonitorSource.current != null && prevMonitorSource.current !== monitorSource) {
      clearWsTraffic();
    }
    prevMonitorSource.current = monitorSource;
  }, [monitorSource]);

  const wsUserApikey = useMemo(() => {
    for (const d of devices) {
      if (d.itemData.apikey) return d.itemData.apikey;
    }
    return undefined;
  }, [devices]);

  useDeviceRealtimeSync(
    (tab === 'devices' || tab === 'monitor') &&
      !devicesLoading &&
      Boolean(wsUserApikey) &&
      mode !== 'lan',
    wsUserApikey,
  );

  return (
    <AppShell
      title="แดชบอร์ด"
      subtitle="อุปกรณ์ eWeLink และสรุปบิล"
      extra={
        <Space size={8}>
          <Button
            size="small"
            icon={<SettingOutlined />}
            onClick={() => chrome.runtime.openOptionsPage()}
          />
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={handleRefresh}
            loading={listFetching}
          >
            รีเฟรช
          </Button>
          <Button
            size="small"
            danger
            icon={<LogoutOutlined />}
            onClick={() => void handleLogout()}
          >
            ออก
          </Button>
        </Space>
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Segmented
          block
          value={tab}
          onChange={(v) => setTab(v as PopupTab)}
          options={[
            { label: 'อุปกรณ์', value: 'devices' },
            { label: 'บิล', value: 'billing' },
            { label: 'Monitor', value: 'monitor' },
          ]}
        />

        <Suspense fallback={null}>
          <ImportReminder devices={devices} />
        </Suspense>

        {tab === 'devices' ? (
          <Segmented
            block
            size="small"
            value={mode}
            onChange={(v) => void setMode(v as 'auto' | 'cloud' | 'lan')}
            options={[
              { label: 'ออโต', value: 'auto' },
              { label: 'cloud', value: 'cloud' },
              { label: 'LAN', value: 'lan' },
            ]}
          />
        ) : null}

        {sessionExpired ? (
          <Alert
            type="warning"
            showIcon
            message="เซสชัน eWeLink หมดอายุ"
            description={loginError ?? 'เข้าสู่ระบบใหม่เพื่อใช้ cloud และคำนวณบิล'}
            action={
              <Button size="small" type="primary" loading={loginLoading} onClick={onLogin}>
                เข้าสู่ระบบใหม่
              </Button>
            }
          />
        ) : null}

        {tab === 'billing' ? (
          <Suspense fallback={<BillingTabFallback />}>
            <BillingPopupSummary />
          </Suspense>
        ) : tab === 'monitor' ? (
          monitorSource === 'lan' ? (
            <WsMonitorPanel source="lan" connectionState={wsState} />
          ) : !wsUserApikey ? (
            listLoading ? (
              <div style={{ textAlign: 'center', padding: 24 }}>
                <Spin tip="รอรายการอุปกรณ์…" />
              </div>
            ) : (
              <Empty description="ไม่พบ apikey จากอุปกรณ์ — เชื่อมต่อ/รีเฟรชรายการก่อน" />
            )
          ) : (
            <WsMonitorPanel />
          )
        ) : (
          <>
            <Row gutter={12}>
              <Col span={8}>
                <Card
                  size="small"
                  style={{ borderColor: tokens.border, textAlign: 'center' }}
                  styles={{ body: { padding: '10px 8px' } }}
                >
                  <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                    ทั้งหมด
                  </Text>
                  <Text
                    strong
                    style={{ fontSize: 22, lineHeight: 1.3, color: tokens.brand.primary }}
                  >
                    {devices.length}
                  </Text>
                </Card>
              </Col>
              <Col span={8}>
                <Card
                  size="small"
                  style={{ borderColor: tokens.border, textAlign: 'center' }}
                  styles={{ body: { padding: '10px 8px' } }}
                >
                  <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                    ออนไลน์
                  </Text>
                  <Text
                    strong
                    style={{ fontSize: 22, lineHeight: 1.3, color: tokens.brand.success }}
                  >
                    {onlineCount}
                  </Text>
                </Card>
              </Col>
              <Col span={8}>
                <Card
                  size="small"
                  style={{ borderColor: tokens.border, textAlign: 'center' }}
                  styles={{ body: { padding: '10px 8px' } }}
                >
                  <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                    ออฟไลน์
                  </Text>
                  <Text
                    strong
                    style={{ fontSize: 22, lineHeight: 1.3, color: tokens.brand.slate500 }}
                  >
                    {devices.length - onlineCount}
                  </Text>
                </Card>
              </Col>
            </Row>

            {families.length > 1 ? (
              <Select
                style={{ width: '100%' }}
                placeholder="เลือกบ้าน"
                value={activeFamilyId}
                onChange={setFamilyId}
                options={families.map((f) => ({ value: f.id, label: f.name }))}
              />
            ) : null}

            {mode === 'lan' && !agentOk ? (
              <Alert
                type="error"
                showIcon
                style={{ fontSize: 12 }}
                message="เปิด LAN agent ก่อน (Options → LAN)"
              />
            ) : null}

            <Alert
              type="info"
              showIcon
              style={{ fontSize: 12 }}
              message={
                mode === 'cloud'
                  ? 'สถานะเริ่มต้นจากรายการอุปกรณ์ · อัปเดตสดผ่าน WebSocket'
                  : mode === 'lan'
                    ? 'สถานะจาก LAN agent'
                    : 'สถานะจาก LAN agent (ถ้าไม่สดจะ fallback เป็น cloud/WS)'
              }
            />

            {listLoading ? (
              <div style={{ textAlign: 'center', padding: 32 }}>
                <Spin tip="กำลังโหลดอุปกรณ์..." />
              </div>
            ) : null}

            {!listLoading && devices.length === 0 ? (
              <Empty
                description={
                  sessionExpired
                    ? 'เข้าสู่ระบบใหม่เพื่อดูอุปกรณ์'
                    : loadError && mode !== 'lan'
                      ? `โหลดอุปกรณ์ไม่สำเร็จ: ${loadError.message}`
                      : 'ไม่พบอุปกรณ์ในบ้านนี้'
                }
              />
            ) : null}

            <Row gutter={[12, 12]}>
              {devices.map((device) => {
                const id = device.itemData.deviceid;
                const kind = classifyDevice(device.itemData);
                const isMeter = kind === 'meter';
                const snapshot = snapshots[id];
                const source = pickDeviceSource(mode, snapshot);
                const status =
                  source === 'lan'
                    ? snapshot
                      ? { params: snapshot.params, online: snapshot.online }
                      : { params: device.itemData.params ?? {}, online: false }
                    : statusMap[id];
                const dataUpdatedAt =
                  isMeter && source === 'lan' && snapshot ? snapshot.updatedAt : statusesUpdatedAt;
                return (
                  <Col key={id} span={24}>
                    <DeviceCard
                      device={device}
                      statusDeviceIds={statusDeviceIds}
                      status={status}
                      source={source}
                      statusLoading={false}
                      statusFetching={false}
                      dataUpdatedAt={isMeter ? dataUpdatedAt : 0}
                    />
                  </Col>
                );
              })}
            </Row>
          </>
        )}
      </Space>
    </AppShell>
  );
}
