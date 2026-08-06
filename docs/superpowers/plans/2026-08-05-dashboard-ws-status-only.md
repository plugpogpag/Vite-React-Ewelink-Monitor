# Dashboard WebSocket-Only Statuses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the popup dashboard devices tab, stop calling the device-status REST API; seed status cache from the devices list `itemData`, then keep it live via WebSocket only.

**Architecture:** Pure `buildStatusMapFromDevices` builds the seed map. `seedStatusesFromDevices` writes it into React Query under the existing `queryKeys.deviceStatuses` key. A new hook `useDeviceStatusesFromDevices` seeds/reseeds when devices finish loading and subscribes to that cache without a network `queryFn`. `DashboardView` switches to the new hook and drops `useDeviceStatusesQuery`.

**Tech Stack:** React 19, TanStack React Query 5, TypeScript, Vitest, existing `useDeviceRealtimeSync` / `applyDeviceStatusPush`.

## Global Constraints

- Spec: [`docs/superpowers/specs/2026-08-05-dashboard-ws-status-only-design.md`](../specs/2026-08-05-dashboard-ws-status-only-design.md)
- Keep families + devices REST on the dashboard
- Do **not** call `fetchAllDeviceStatuses` from dashboard
- Refresh = refetch devices + reseed status cache from new `itemData` (overwrite)
- Do not change WebSocket connect/parse
- Do not delete `useDeviceStatusesQuery` / `fetchAllDeviceStatuses` from the repo (orphaned is fine)
- UI copy remains Thai
- Do **not** commit unless the user explicitly asks (skip commit steps by default)

## File map

| File | Role |
|------|------|
| `src/utils/deviceStatusCache.ts` | Add `buildStatusMapFromDevices` + `seedStatusesFromDevices` |
| `src/utils/deviceStatusCache.test.ts` | Unit tests for build/seed |
| `src/hooks/useDeviceStatusesFromDevices.ts` | Seed/reseed + cache subscribe (no status REST) |
| `src/pages/popup/DashboardView.tsx` | Wire new hook; remove status REST query |

---

### Task 1: Seed helpers in `deviceStatusCache`

**Files:**
- Modify: `src/utils/deviceStatusCache.ts`
- Create: `src/utils/deviceStatusCache.test.ts`

**Interfaces:**
- Consumes: `EwelinkDevice`, `EwelinkDeviceStatus` from `@/utils/api`; `queryKeys` from `@/hooks/queryKeys`; `QueryClient` from `@tanstack/react-query`
- Produces:
  - `buildStatusMapFromDevices(devices: EwelinkDevice[]): Record<string, EwelinkDeviceStatus>`
  - `seedStatusesFromDevices(queryClient: QueryClient, devices: EwelinkDevice[]): void`

- [ ] **Step 1: Write the failing test**

Create `src/utils/deviceStatusCache.test.ts`:

```ts
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queryKeys';
import type { EwelinkDevice } from '@/utils/api';
import {
  buildStatusMapFromDevices,
  seedStatusesFromDevices,
} from '@/utils/deviceStatusCache';

function makeDevice(
  id: string,
  online: boolean,
  params?: Record<string, unknown>,
): EwelinkDevice {
  return {
    itemType: 1,
    itemData: {
      deviceid: id,
      name: id,
      online,
      ui: '',
      brandName: 'Sonoff',
      productModel: 'POWCT',
      params,
    },
  };
}

describe('buildStatusMapFromDevices', () => {
  it('maps deviceid → online + params (empty object when params missing)', () => {
    const map = buildStatusMapFromDevices([
      makeDevice('a', true, { power: 12 }),
      makeDevice('b', false),
    ]);
    expect(map).toEqual({
      a: { online: true, params: { power: 12 } },
      b: { online: false, params: {} },
    });
  });
});

describe('seedStatusesFromDevices', () => {
  it('writes sorted deviceStatuses query key and overwrites prior cache', () => {
    const qc = new QueryClient();
    const idsKey = queryKeys.deviceStatuses(['a', 'b']);

    seedStatusesFromDevices(qc, [
      makeDevice('b', true, { power: 1 }),
      makeDevice('a', false, { power: 2 }),
    ]);
    expect(qc.getQueryData(idsKey)).toEqual({
      b: { online: true, params: { power: 1 } },
      a: { online: false, params: { power: 2 } },
    });

    seedStatusesFromDevices(qc, [makeDevice('a', true, { power: 99 })]);
    expect(qc.getQueryData(queryKeys.deviceStatuses(['a']))).toEqual({
      a: { online: true, params: { power: 99 } },
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/utils/deviceStatusCache.test.ts`

Expected: FAIL (exports not found / not a function)

- [ ] **Step 3: Write minimal implementation**

Append to `src/utils/deviceStatusCache.ts` (add imports for `EwelinkDevice` and `queryKeys` if missing):

```ts
import type { QueryClient } from '@tanstack/react-query';
import { fetchDeviceStatus, type EwelinkDevice, type EwelinkDeviceStatus } from '@/utils/api';
import { mergeParamsFromPush, mergeSwitchParams, readSwitchOn } from '@/utils/deviceKind';
import { queryKeys } from '@/hooks/queryKeys';

// ... existing code ...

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
  const map = buildStatusMapFromDevices(devices);
  queryClient.setQueryData(queryKeys.deviceStatuses(ids), map, {
    updatedAt: Date.now(),
  });
}
```

Note: keep existing exports (`applyDeviceStatusPush`, etc.) unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/utils/deviceStatusCache.test.ts`

Expected: PASS

- [ ] **Step 5: Commit** — skip unless user asks

---

### Task 2: Hook `useDeviceStatusesFromDevices`

**Files:**
- Create: `src/hooks/useDeviceStatusesFromDevices.ts`

**Interfaces:**
- Consumes: `seedStatusesFromDevices` from Task 1; `queryKeys.deviceStatuses`; `EwelinkDevice` / `EwelinkDeviceStatus`; `useQuery` / `useQueryClient`
- Produces:
  - `useDeviceStatusesFromDevices(devices: EwelinkDevice[]): { data: Record<string, EwelinkDeviceStatus>; dataUpdatedAt: number }`

- [ ] **Step 1: Implement the hook**

Create `src/hooks/useDeviceStatusesFromDevices.ts`:

```ts
import { useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EwelinkDevice, EwelinkDeviceStatus } from '@/utils/api';
import { seedStatusesFromDevices } from '@/utils/deviceStatusCache';
import { queryKeys } from './queryKeys';

/**
 * Subscribe to deviceStatuses cache seeded from the devices list.
 * No status REST fetch — live updates come from WebSocket patches.
 */
export function useDeviceStatusesFromDevices(devices: EwelinkDevice[]) {
  const queryClient = useQueryClient();
  const stableIds = useMemo(
    () => devices.map((d) => d.itemData.deviceid).sort(),
    [devices],
  );
  const idsKey = stableIds.join('\0');
  const lastSeedKey = useRef<string | null>(null);

  useEffect(() => {
    if (devices.length === 0) {
      lastSeedKey.current = null;
      return;
    }
    // Reseed when the devices snapshot identity changes (load or refresh).
    // Include a content fingerprint so refetch with new itemData reseeds.
    const fingerprint = devices
      .map((d) => {
        const p = d.itemData.params;
        return `${d.itemData.deviceid}:${d.itemData.online}:${JSON.stringify(p ?? null)}`;
      })
      .sort()
      .join('|');
    const seedKey = `${idsKey}::${fingerprint}`;
    if (lastSeedKey.current === seedKey) return;
    lastSeedKey.current = seedKey;
    seedStatusesFromDevices(queryClient, devices);
  }, [devices, idsKey, queryClient]);

  const query = useQuery({
    queryKey: queryKeys.deviceStatuses(stableIds),
    queryFn: async () => {
      return (
        queryClient.getQueryData<Record<string, EwelinkDeviceStatus>>(
          queryKeys.deviceStatuses(stableIds),
        ) ?? {}
      );
    },
    enabled: stableIds.length > 0,
    staleTime: Infinity,
    refetchInterval: false,
    structuralSharing: false,
  });

  return {
    data: query.data ?? {},
    dataUpdatedAt: query.dataUpdatedAt,
  };
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`

Expected: no errors related to the new hook

- [ ] **Step 3: Commit** — skip unless user asks

---

### Task 3: Wire `DashboardView`

**Files:**
- Modify: `src/pages/popup/DashboardView.tsx`

**Interfaces:**
- Consumes: `useDeviceStatusesFromDevices` from Task 2; existing `useDevicesQuery`, `useDeviceRealtimeSync`
- Produces: dashboard that never enables `useDeviceStatusesQuery`

- [ ] **Step 1: Replace status query wiring**

In `src/pages/popup/DashboardView.tsx`:

1. Remove import of `useDeviceStatusesQuery`.
2. Add: `import { useDeviceStatusesFromDevices } from '@/hooks/useDeviceStatusesFromDevices';`
3. Remove `statusesEnabled` and the whole `useDeviceStatusesQuery(...)` block.
4. After `useDevicesQuery`, add:

```ts
  const { data: statusMap = {}, dataUpdatedAt: statusesUpdatedAt } =
    useDeviceStatusesFromDevices(devices);
```

5. Keep `statusDeviceIds` useMemo (still needed for `DeviceCard` / switch slice).

6. Change `handleRefresh` to only refetch devices:

```ts
  const handleRefresh = () => {
    void refetchDevices();
  };
```

7. Change loading flags:

```ts
  const listLoading = familiesLoading || devicesLoading;
  const listFetching = devicesFetching;
```

8. Keep `useDeviceRealtimeSync` as today (devices tab + apikey).

9. Update Alert message to:

```ts
message="สถานะเริ่มต้นจากรายการอุปกรณ์ · อัปเดตสดผ่าน WebSocket"
```

10. In the device map, stop passing REST-driven loading flags:

```tsx
                    <DeviceCard
                      device={device}
                      statusDeviceIds={statusDeviceIds}
                      status={statusMap[id]}
                      statusLoading={false}
                      statusFetching={false}
                      dataUpdatedAt={isMeter ? statusesUpdatedAt : 0}
                    />
```

(`isMeter` can remain for `dataUpdatedAt` only.)

- [ ] **Step 2: Typecheck + unit tests**

Run:

```bash
npm run typecheck
npm test -- src/utils/deviceStatusCache.test.ts
```

Expected: PASS / no type errors

- [ ] **Step 3: Manual check (Chrome extension popup)**

1. Open popup dashboard → devices tab
2. Confirm DevTools Network: no `/device/thing/status` (or equivalent status batch) on open
3. Cards show online/params from list immediately
4. Toggle a switch / wait for meter push → UI updates without Refresh
5. Click Refresh → device list reloads; statuses reset from list then accept WS again

- [ ] **Step 4: Commit** — skip unless user asks

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| No status REST on dashboard | Task 3 |
| Seed from `itemData.params` / `online` | Task 1–2 |
| WS updates via existing cache patch | unchanged + Task 3 keeps realtime hook |
| Refresh reseeds from new list | Task 2 fingerprint + Task 3 refresh |
| Keep devices/families API | Task 3 |
| Do not delete old status query module | no delete task |

## Placeholder / consistency self-review

- Function names: `buildStatusMapFromDevices`, `seedStatusesFromDevices`, `useDeviceStatusesFromDevices` — consistent across tasks
- Query key: always `queryKeys.deviceStatuses(sortedIds)` matching existing `applyDeviceStatusPush` / `useDeviceStatusSlice`
- No TBD / “similar to Task N” gaps
