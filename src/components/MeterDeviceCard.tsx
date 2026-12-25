import { memo, useMemo } from 'react';
import { Card, Descriptions, Spin, Tag, Typography } from 'antd';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { buildMeterDisplayRows } from '@/utils/meterDisplay';
import { readSwitchOn, resolveSwitchControlParams } from '@/utils/deviceKind';
import type { DeviceSource } from '@/utils/lanTransport';
import DeviceSwitch from '@/components/DeviceSwitch';
import dayjs from '@/theme/dayjs';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

type Props = {
  device: EwelinkDevice;
  statusDeviceIds: string[];
  status?: EwelinkDeviceStatus | null;
  source?: DeviceSource;
  statusLoading?: boolean;
  statusFetching?: boolean;
  dataUpdatedAt?: number;
};

function MeterDeviceCard({
  device,
  statusDeviceIds,
  status,
  source,
  statusLoading = false,
  statusFetching = false,
  dataUpdatedAt = 0,
}: Props) {
  const { itemData } = device;
  const params = status?.params ?? itemData.params;
  const isOnline = status?.online ?? itemData.online;
  const hasSwitch = readSwitchOn(resolveSwitchControlParams(status?.params, itemData.params)) !== null;
  const rows = useMemo(() => buildMeterDisplayRows(params ?? {}), [params]);

  return (
    <Card
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>{itemData.name}</span>
          <Tag color="blue" style={{ margin: 0 }}>
            มิเตอร์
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
          {(statusFetching || statusLoading) && <Spin size="small" />}
        </div>
      }
      size="small"
      style={{
        borderColor: tokens.border,
        boxShadow: isOnline ? `0 0 0 1px rgba(79, 195, 247, 0.25)` : undefined,
      }}
    >
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label="รุ่น">
          {itemData.brandName} {itemData.productModel}
        </Descriptions.Item>
        {hasSwitch ? (
          <Descriptions.Item label="สวิตช์">
            <DeviceSwitch
              device={device}
              statusDeviceIds={statusDeviceIds}
              status={status}
              source={source}
            />
          </Descriptions.Item>
        ) : null}
        {rows.length > 0 ? (
          rows.map((row) => (
            <Descriptions.Item key={row.key} label={row.label}>
              <Text style={row.color ? { color: row.color, fontWeight: 600 } : undefined}>
                {row.text}
              </Text>
            </Descriptions.Item>
          ))
        ) : (
          <Descriptions.Item label="สถานะ">รอข้อมูลมิเตอร์…</Descriptions.Item>
        )}
      </Descriptions>
      {dataUpdatedAt > 0 && (
        <Text type="secondary" style={{ fontSize: 11, marginTop: 8, display: 'block' }}>
          อัปเดตล่าสุด: {dayjs(dataUpdatedAt).format('D MMM BBBB HH:mm:ss')}
        </Text>
      )}
    </Card>
  );
}

export default memo(MeterDeviceCard);
