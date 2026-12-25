import { memo } from 'react';
import { Card, Space, Tag, Typography } from 'antd';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { readSwitchOn, resolveSwitchControlParams } from '@/utils/deviceKind';
import { useDeviceStatusSlice } from '@/hooks/useDeviceStatusSlice';
import type { DeviceSource } from '@/utils/lanTransport';
import DeviceSwitch from '@/components/DeviceSwitch';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

type Props = {
  device: EwelinkDevice;
  statusDeviceIds: string[];
  status?: EwelinkDeviceStatus | null;
  source?: DeviceSource;
};

function SwitchDeviceCard({ device, statusDeviceIds, status: statusProp, source }: Props) {
  const liveStatus = useDeviceStatusSlice(
    source === 'lan' ? [] : statusDeviceIds,
    device.itemData.deviceid,
  );
  // โหมด LAN ใช้ค่าจาก LAN เท่านั้น — cache ของ cloud อาจค้างค่าจากการกดครั้งก่อน
  const status = source === 'lan' ? statusProp : (liveStatus ?? statusProp);
  const { itemData } = device;
  const params = resolveSwitchControlParams(status?.params, itemData.params);
  const isOnline = status?.online ?? itemData.online;
  const switchOn = readSwitchOn(params);

  return (
    <Card
      size="small"
      style={{ borderColor: tokens.border }}
      styles={{ body: { padding: '12px 16px' } }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <Space size={8} wrap>
            <Text strong>{itemData.name}</Text>
            <Tag color="gold" style={{ margin: 0 }}>
              สวิตช์
            </Tag>
            {source === 'lan' ? (
              <Tag color="geekblue" style={{ margin: 0 }}>
                LAN
              </Tag>
            ) : source === 'cloud' ? (
              <Tag color="default" style={{ margin: 0, opacity: 0.75 }}>
                cloud
              </Tag>
            ) : null}
            <Tag
              color={isOnline ? 'success' : 'default'}
              style={isOnline ? { borderColor: tokens.brand.success } : undefined}
            >
              {isOnline ? 'ออนไลน์' : 'ออฟไลน์'}
            </Tag>
          </Space>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
            {itemData.brandName} {itemData.productModel}
          </Text>
        </div>
        <Space direction="vertical" size={4} align="end">
          <DeviceSwitch
            device={device}
            statusDeviceIds={statusDeviceIds}
            status={statusProp}
            source={source}
          />
          {switchOn === null ? (
            <Text type="secondary" style={{ fontSize: 11 }}>
              ไม่รองรับสวิตช์
            </Text>
          ) : null}
        </Space>
      </div>
    </Card>
  );
}

export default memo(SwitchDeviceCard);
