import type { BillingReport } from './types';

export type PerDeviceLine = BillingReport['perDevice'][number];

/** Fill missing device names from a deviceid → name map. */
export function enrichPerDeviceNames(
  perDevice: PerDeviceLine[],
  names: Record<string, string>,
): PerDeviceLine[] {
  const nameOf = (id: string) =>
    names[id] ?? perDevice.find((p) => p.deviceId === id)?.name ?? id;
  return perDevice.map((d) => {
    const base = names[d.deviceId] ?? d.name ?? d.deviceId;
    return {
      ...d,
      name: d.excludes?.length ? `${base} (ไม่รวม ${d.excludes.map(nameOf).join(', ')})` : base,
    };
  });
}

export function deviceNameLabel(
  deviceId: string,
  name: string | undefined,
  names?: Record<string, string>,
): string {
  return names?.[deviceId] ?? name ?? deviceId;
}
