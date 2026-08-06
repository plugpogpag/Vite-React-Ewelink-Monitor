import { memo } from 'react';
import { Card, Tag, Typography } from 'antd';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

type Props = {
  device: EwelinkDevice;
  status?: EwelinkDeviceStatus | null;
};

/** Compact row for devices that are neither meters nor switches. */
function OtherDeviceCard({ device, status }: Props) {
  const { itemData } = device;
  const isOnline = status?.online ?? itemData.online;

  return (
    <Card
      size="small"
      style={{ borderColor: tokens.border }}
      styles={{ body: { padding: '12px 16px' } }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <Text strong>{itemData.name}</Text>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
            {itemData.brandName} {itemData.productModel}
          </Text>
        </div>
        <Tag color={isOnline ? 'success' : 'default'}>
          {isOnline ? 'ออนไลน์' : 'ออฟไลน์'}
        </Tag>
      </div>
    </Card>
  );
}

export default memo(OtherDeviceCard);
