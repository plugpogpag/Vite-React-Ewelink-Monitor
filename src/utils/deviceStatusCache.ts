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
/** ต่ออุปกรณ์ แยกตามช่อง (undefined = ทั้งตัว) */
const recentSwitchToggles = new Map<string, Map<number | undefined, { on: boolean; until: number }>>();
/** Last applied WS `d_seq` per device — survives deviceStatuses query-key remounts. */
const lastAppliedDeviceSeq = new Map<string, string>();

export function markRecentSwitchToggle(deviceId: string, on: boolean, outlet?: number) {
  const guards = recentSwitchToggles.get(deviceId) ?? new Map();
  guards.set(outlet, { on, until: Date.now() + TOGGLE_GUARD_MS });
  recentSwitchToggles.set(deviceId, guards);
}

export function clearRecentSwitchToggle(deviceId: string, outlet?: number) {
  recentSwitchToggles.get(deviceId)?.delete(outlet);
}

/** Test helper — wipe device-scoped d_seq memory. */
export function clearLastAppliedDeviceSeq() {
  lastAppliedDeviceSeq.clear();
}

export function isSameDeviceSeq(
  previous: number | string | undefined,
  incoming: number | string | undefined,
): boolean {
  if (previous === undefined || incoming === undefined) return false;
  return String(previous) === String(incoming);
}

export function mergeServerDeviceStatus(
  deviceId: string,
  cached: EwelinkDeviceStatus,
  server: EwelinkDeviceStatus,
): EwelinkDeviceStatus {
  const withDSeq = (row: EwelinkDeviceStatus): EwelinkDeviceStatus =>
    cached.dSeq !== undefined ? { ...row, dSeq: cached.dSeq } : row;

  const guards = recentSwitchToggles.get(deviceId);
  let params = server.params;
  for (const [outlet, guard] of guards ?? []) {
    const serverOn = readSwitchOn(server.params ?? {}, outlet);
    if (Date.now() < guard.until && serverOn !== null && serverOn !== guard.on) {
      params = mergeSwitchParams(params, guard.on, outlet);
    } else {
      guards?.delete(outlet);
    }
  }
  return withDSeq(params === server.params ? server : { ...server, params });
}

export function patchDeviceInStatusCaches(
  queryClient: QueryClient,
  deviceId: string,
  updater: (current: EwelinkDeviceStatus) => EwelinkDeviceStatus,
): boolean {
  const entries = queryClient.getQueriesData<Record<string, EwelinkDeviceStatus>>({
    queryKey: [...queryKeys.all, 'deviceStatuses'],
  });
  let wrote = false;
  for (const [key, old] of entries) {
    const base = old ?? {};
    const current = base[deviceId] ?? { params: {} };
    const next = updater(current);
    if (next === current) continue;
    queryClient.setQueryData(key, { ...base, [deviceId]: next }, { updatedAt: Date.now() });
    wrote = true;
  }
  return wrote;
}

export function applyDeviceStatusPush(
  queryClient: QueryClient,
  deviceId: string,
  patch: {
    params?: Record<string, unknown>;
    online?: boolean;
    dSeq?: number | string;
  },
) {
  if (
    patch.dSeq !== undefined &&
    isSameDeviceSeq(lastAppliedDeviceSeq.get(deviceId), patch.dSeq)
  ) {
    return;
  }

  const statusCaches = queryClient.getQueriesData<Record<string, EwelinkDeviceStatus>>({
    queryKey: [...queryKeys.all, 'deviceStatuses'],
  });
  const hadDeviceRow = statusCaches.some(([, map]) => map?.[deviceId] != null);

  const wrote = patchDeviceInStatusCaches(queryClient, deviceId, (row) => {
    if (isSameDeviceSeq(row.dSeq, patch.dSeq)) {
      return row;
    }

    let params = row.params;
    if (patch.params) {
      params = mergeParamsFromPush(row.params ?? {}, patch.params);
      for (const [outlet, guard] of recentSwitchToggles.get(deviceId) ?? []) {
        const pushOn = readSwitchOn(patch.params, outlet);
        if (Date.now() < guard.until && pushOn !== null && pushOn !== guard.on) {
          params = mergeSwitchParams(params, guard.on, outlet);
        }
      }
    }
    return {
      ...row,
      online: patch.online ?? row.online,
      params,
      ...(patch.dSeq !== undefined ? { dSeq: patch.dSeq } : {}),
    };
  });

  // Remember seq only after a real status cache saw this device (avoid blocking later UI).
  if (patch.dSeq !== undefined && (wrote || hadDeviceRow)) {
    lastAppliedDeviceSeq.set(deviceId, String(patch.dSeq));
  }
}

export function patchSwitchInStatusCaches(
  queryClient: QueryClient,
  deviceId: string,
  currentParams: Record<string, unknown>,
  nextOn: boolean,
  outlet?: number,
) {
  markRecentSwitchToggle(deviceId, nextOn, outlet);
  patchDeviceInStatusCaches(queryClient, deviceId, (row) => ({
    ...row,
    params: mergeSwitchParams(
      resolveSwitchControlParams(row.params, currentParams),
      nextOn,
      outlet,
    ),
  }));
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
      ...(live.dSeq !== undefined ? { dSeq: live.dSeq } : {}),
    };
  }

  queryClient.setQueryData(key, merged, { updatedAt: Date.now() });
}
