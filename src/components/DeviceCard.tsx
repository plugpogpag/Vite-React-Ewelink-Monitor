import { memo } from 'react';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { classifyDevice } from '@/utils/deviceKind';
import MeterDeviceCard from '@/components/MeterDeviceCard';
import OtherDeviceCard from '@/components/OtherDeviceCard';
import SwitchDeviceCard from '@/components/SwitchDeviceCard';

type Props = {
  device: EwelinkDevice;
  statusDeviceIds: string[];
  status?: EwelinkDeviceStatus | null;
  statusLoading?: boolean;
  statusFetching?: boolean;
  dataUpdatedAt?: number;
};

function DeviceCard({
  device,
  statusDeviceIds,
  status,
  statusLoading = false,
  statusFetching = false,
  dataUpdatedAt = 0,
}: Props) {
  const kind = classifyDevice(device.itemData);

  if (kind === 'meter') {
    return (
      <MeterDeviceCard
        device={device}
        status={status}
        statusLoading={statusLoading}
        statusFetching={statusFetching}
        dataUpdatedAt={dataUpdatedAt}
      />
    );
  }

  if (kind === 'switch') {
    return (
      <SwitchDeviceCard device={device} statusDeviceIds={statusDeviceIds} status={status} />
    );
  }

  return <OtherDeviceCard device={device} status={status} />;
}

export default memo(DeviceCard);
