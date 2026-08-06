import type { QueryClient } from '@tanstack/react-query';
import { fetchDeviceStatus, type EwelinkDevice, type EwelinkDeviceStatus } from '@/utils/api';
import {
  mergeParamsFromPush,
  mergeSwitchParams,
  readSwitchOn,
  resolveSwitchControlParams,
} from '@/utils/deviceKind';
import { queryKeys } from '@/hooks/queryKeys';

const TOGGLE_GUARD_MS = 8_000;
const recentSwitchToggles = new Map<string, { on: boolean; until: number }>();

export function markRecentSwitchToggle(deviceId: string, on: boolean) {
  recentSwitchToggles.set(deviceId, { on, until: Date.now() + TOGGLE_GUARD_MS });
}

export function clearRecentSwitchToggle(deviceId: string) {
  recentSwitchToggles.delete(deviceId);
}

export function mergeServerDeviceStatus(
  deviceId: string,
  cached: EwelinkDeviceStatus,
  server: EwelinkDeviceStatus,
): EwelinkDeviceStatus {
  const guard = recentSwitchToggles.get(deviceId);
  if (guard && Date.now() < guard.until) {
    const serverOn = readSwitchOn(server.params ?? {});
    if (serverOn !== null && serverOn !== guard.on) {
      return {
        ...server,
        params: mergeSwitchParams(server.params ?? cached.params ?? {}, guard.on),
      };
    }
    recentSwitchToggles.delete(deviceId);
  } else if (guard) {
    recentSwitchToggles.delete(deviceId);
  }
  return server;
}

export function patchDeviceInStatusCaches(
  queryClient: QueryClient,
  deviceId: string,
  updater: (current: EwelinkDeviceStatus) => EwelinkDeviceStatus,
) {
  queryClient.setQueriesData<Record<string, EwelinkDeviceStatus>>(
    { queryKey: [...queryKeys.all, 'deviceStatuses'] },
    (old) => {
      const base = old ?? {};
      const current = base[deviceId] ?? { params: {} };
      return { ...base, [deviceId]: updater(current) };
    },
    { updatedAt: Date.now() },
  );
}

export function patchSwitchInStatusCaches(
  queryClient: QueryClient,
  deviceId: string,
  currentParams: Record<string, unknown>,
  nextOn: boolean,
) {
  markRecentSwitchToggle(deviceId, nextOn);
  patchDeviceInStatusCaches(queryClient, deviceId, (row) => ({
    ...row,
    params: mergeSwitchParams(
      resolveSwitchControlParams(row.params, currentParams),
      nextOn,
    ),
  }));
}

export function applyDeviceStatusPush(
  queryClient: QueryClient,
  deviceId: string,
  patch: { params?: Record<string, unknown>; online?: boolean },
) {
  patchDeviceInStatusCaches(queryClient, deviceId, (row) => {
    let params = row.params;
    if (patch.params) {
      params = mergeParamsFromPush(row.params ?? {}, patch.params);
      const guard = recentSwitchToggles.get(deviceId);
      if (guard && Date.now() < guard.until) {
        const pushOn = readSwitchOn(patch.params);
        if (pushOn !== null && pushOn !== guard.on) {
          params = mergeSwitchParams(params, guard.on);
        }
      }
    }
    return {
      ...row,
      online: patch.online ?? row.online,
      params,
    };
  });
}

/** Fetch one device and merge into existing deviceStatuses cache entries. */
export async function refreshDeviceInStatusCaches(
  queryClient: QueryClient,
  deviceId: string,
) {
  const status = await fetchDeviceStatus(deviceId);
  patchDeviceInStatusCaches(queryClient, deviceId, (cached) =>
    mergeServerDeviceStatus(deviceId, cached, status),
  );
}

export function buildStatusMapFromDevices(
  devices: EwelinkDevice[],
): Record<string, EwelinkDeviceStatus> {
  const map: Record<string, EwelinkDeviceStatus> = {};
  for (const device of devices) {
    const id = device.itemData.deviceid;
    map[id] = {
      online: device.itemData.online,
      params: device.itemData.params ?? {},
    };
  }
  return map;
}

export function seedStatusesFromDevices(
  queryClient: QueryClient,
  devices: EwelinkDevice[],
): void {
  const ids = devices.map((d) => d.itemData.deviceid).sort();
  const key = queryKeys.deviceStatuses(ids);
  const prev =
    queryClient.getQueryData<Record<string, EwelinkDeviceStatus>>(key) ?? {};
  const fromList = buildStatusMapFromDevices(devices);
  const merged: Record<string, EwelinkDeviceStatus> = {};

  for (const id of ids) {
    const listRow = fromList[id]!;
    const live = prev[id];
    if (!live) {
      merged[id] = listRow;
      continue;
    }
    // Keep live WS / optimistic params; use list params only as switch template.
    merged[id] = {
      online: listRow.online,
      params: resolveSwitchControlParams(live.params, listRow.params),
    };
  }

  queryClient.setQueryData(key, merged, { updatedAt: Date.now() });
}
