import { memo } from 'react';
import { Card, Space, Switch, Tag, Typography, message } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { buildSwitchParams, mergeSwitchParams, readSwitchOn, resolveSwitchControlParams } from '@/utils/deviceKind';
import {
  clearRecentSwitchToggle,
  patchDeviceInStatusCaches,
  patchSwitchInStatusCaches,
} from '@/utils/deviceStatusCache';
import { useDeviceStatusSlice } from '@/hooks/useDeviceStatusSlice';
import { sendEwelinkDeviceUpdate } from '@/utils/ewelinkRealtime';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

type Props = {
  device: EwelinkDevice;
  statusDeviceIds: string[];
  status?: EwelinkDeviceStatus | null;
};

function SwitchDeviceCard({ device, statusDeviceIds, status: statusProp }: Props) {
  const queryClient = useQueryClient();
  const liveStatus = useDeviceStatusSlice(statusDeviceIds, device.itemData.deviceid);
  const status = liveStatus ?? statusProp;
  const { itemData } = device;
  const params = resolveSwitchControlParams(status?.params, itemData.params);
  const isOnline = status?.online ?? itemData.online;
  const switchOn = readSwitchOn(params);

  const toggleMutation = useMutation({
    mutationFn: async (nextOn: boolean) => {
      const deviceApikey = itemData.apikey;
      if (!deviceApikey) {
        throw new Error('ไม่พบ apikey ของอุปกรณ์');
      }
      await sendEwelinkDeviceUpdate({
        deviceId: itemData.deviceid,
        deviceApikey,
        params: buildSwitchParams(params, nextOn),
      });
      return nextOn;
    },
    onMutate: (nextOn) => {
      patchSwitchInStatusCaches(queryClient, itemData.deviceid, params, nextOn);
    },
    onSuccess: () => {
      clearRecentSwitchToggle(itemData.deviceid);
    },
    onError: (err, nextOn) => {
      clearRecentSwitchToggle(itemData.deviceid);
      // Revert UI without re-arming the toggle guard (so a late-success WS can apply).
      patchDeviceInStatusCaches(queryClient, itemData.deviceid, (row) => ({
        ...row,
        params: mergeSwitchParams(
          resolveSwitchControlParams(row.params, params),
          !nextOn,
        ),
      }));
      message.error(err instanceof Error ? err.message : 'สั่งอุปกรณ์ไม่สำเร็จ');
    },
  });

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
          <Switch
            checked={switchOn ?? false}
            loading={toggleMutation.isPending}
            disabled={!isOnline || switchOn === null}
            checkedChildren="เปิด"
            unCheckedChildren="ปิด"
            onChange={(checked) => toggleMutation.mutate(checked)}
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
