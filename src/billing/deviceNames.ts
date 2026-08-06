import type { BillingReport } from './types';

export type PerDeviceLine = BillingReport['perDevice'][number];

/** Fill missing device names from a deviceid → name map. */
export function enrichPerDeviceNames(
  perDevice: PerDeviceLine[],
  names: Record<string, string>,
): PerDeviceLine[] {
  return perDevice.map((d) => ({
    ...d,
    name: names[d.deviceId] ?? d.name ?? d.deviceId,
  }));
}

export function deviceNameLabel(
  deviceId: string,
  name: string | undefined,
  names?: Record<string, string>,
): string {
  return names?.[deviceId] ?? name ?? deviceId;
}
