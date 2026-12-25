import { useState } from 'react';
import { Popconfirm, Switch, message } from 'antd';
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
import { getLanSettings, lanCommand, type DeviceSource } from '@/utils/lanTransport';

const LAN_CONFIRM_MS = 8_000;

type Props = {
  device: EwelinkDevice;
  statusDeviceIds: string[];
  status?: EwelinkDeviceStatus | null;
  source?: DeviceSource;
};

/** ปุ่มเปิดปิดของอุปกรณ์ ใช้ร่วมกันทั้งการ์ดสวิตช์และการ์ดมิเตอร์ — ถามก่อนสั่งทุกครั้ง */
export default function DeviceSwitch({
  device,
  statusDeviceIds,
  status: statusProp,
  source,
}: Props) {
  const queryClient = useQueryClient();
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
  const [lanOptimistic, setLanOptimistic] = useState<{
    next: boolean;
    base: boolean | null;
  } | null>(null);
  // อุปกรณ์รายงานสถานะใหม่แล้ว เลิกใช้ค่าที่เดาไว้
  if (lanOptimistic && switchOn !== lanOptimistic.base) setLanOptimistic(null);

  const [asking, setAsking] = useState(false);
  const [target, setTarget] = useState(false);

  const toggleMutation = useMutation({
    // เน็ตหลุดให้ล้มเหลวทันที ไม่ค้างคำสั่งไว้ส่งทีหลัง
    networkMode: 'always',
    mutationFn: async (nextOn: boolean) => {
      if (source === 'lan') {
        const nextParams = buildSwitchParams(params, nextOn);
        const command = Array.isArray(params.switches) ? 'switches' : 'switch';
        await lanCommand(await getLanSettings(), itemData.deviceid, command, nextParams);
        return nextOn;
      }

      const deviceApikey = itemData.apikey;
      if (!deviceApikey) throw new Error('ไม่พบ apikey ของอุปกรณ์');
      await sendEwelinkDeviceUpdate({
        deviceId: itemData.deviceid,
        deviceApikey,
        params: buildSwitchParams(params, nextOn),
      });
      return nextOn;
    },
    onMutate: (nextOn) => {
      if (source === 'lan') setLanOptimistic({ next: nextOn, base: switchOn });
      patchSwitchInStatusCaches(queryClient, itemData.deviceid, params, nextOn);
    },
    onSuccess: (nextOn) => {
      // LAN ไม่รายงานกลับมาก็ไม่เชื่อค่าที่เดาไว้ตลอดไป
      if (source === 'lan') {
        setTimeout(() => setLanOptimistic((now) => (now?.next === nextOn ? null : now)), LAN_CONFIRM_MS);
      }
      clearRecentSwitchToggle(itemData.deviceid);
    },
    onError: (err, nextOn) => {
      if (source === 'lan') setLanOptimistic(null);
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

  const checked =
    (source === 'lan' && lanOptimistic && switchOn === lanOptimistic.base
      ? lanOptimistic.next
      : toggleMutation.isPending
        ? toggleMutation.variables
        : switchOn) ?? false;
  const disabled = !isOnline || switchOn === null;
  // สถานะเปลี่ยนไปเองระหว่างถาม ให้ทิ้งคำถามเดิม
  if (asking && (disabled || target === checked)) setAsking(false);

  return (
    <Popconfirm
      title={
        target
          ? 'เปิดสวิตช์นี้? อุปกรณ์ที่ต่ออยู่จะทำงาน'
          : 'ปิดสวิตช์นี้? อุปกรณ์ที่ต่ออยู่จะดับ'
      }
      okText={target ? 'เปิดสวิตช์' : 'ปิดสวิตช์'}
      cancelText="ยกเลิก"
      okButtonProps={{ danger: !target }}
      disabled={disabled || toggleMutation.isPending}
      open={asking}
      onOpenChange={setAsking}
      onConfirm={() => toggleMutation.mutate(target)}
    >
      <Switch
        aria-label={`สวิตช์ ${itemData.name}`}
        checked={checked}
        loading={toggleMutation.isPending}
        disabled={disabled}
        checkedChildren="เปิด"
        unCheckedChildren="ปิด"
        onChange={setTarget}
      />
    </Popconfirm>
  );
}
