# Dashboard device statuses: WebSocket-only (seed from device list)

**Date:** 2026-08-05  
**Status:** Approved (2026-08-05) — plan ready  
**Scope:** Popup dashboard devices tab (`DashboardView`)

## Problem

The dashboard currently:

1. Fetches families + devices (REST)
2. Fetches all device statuses once via `useDeviceStatusesQuery` → `fetchAllDeviceStatuses`
3. Keeps statuses fresh via eWeLink WebSocket (`useDeviceRealtimeSync`)

The status REST round-trip is redundant for live monitoring and adds load/latency. The user wants **live status from WebSocket only**, while still using the devices list API for inventory.

## Goals

- Dashboard devices tab must **not** call the device status REST API.
- Initial status values come from the devices list payload (`itemData.params`, `itemData.online`).
- After seed, updates come only from WebSocket pushes into the existing React Query `deviceStatuses` cache.
- Refresh button refetches devices, then **reseeds** status cache from the new `itemData` (replacing prior cache), then continues with WebSocket.

## Non-goals

- Changing billing / options pages or other consumers of `useDevicesQuery`.
- Removing `fetchAllDeviceStatuses` / `useDeviceStatusesQuery` from the codebase (may remain unused by dashboard).
- Changing WebSocket connect/auth/parse behavior.
- Replacing the devices/families REST APIs on the dashboard.

## Design

### Data flow

```
families API ──► family picker
devices API  ──► device cards (name, kind, apikey for WS)
              └── seed/reseed ──► deviceStatuses RQ cache
WebSocket push ─────────────────► applyDeviceStatusPush(cache)
UI (counts, DeviceCard) ◄──────── read cache (subscribe)
```

### Seeding

Add `seedStatusesFromDevices(queryClient, devices)` in `src/utils/deviceStatusCache.ts`:

- Build `Record<deviceId, EwelinkDeviceStatus>` from each device:
  - `params`: `itemData.params ?? {}`
  - `online`: `itemData.online`
- `queryClient.setQueryData(queryKeys.deviceStatuses(sortedIds), map, { updatedAt: Date.now() })`
- Call only when devices query completes successfully (initial load or refresh), not on every render.

### Hook

Replace dashboard use of `useDeviceStatusesQuery` with a new hook, e.g. `useDeviceStatusesFromDevices(devices)`:

- Computes stable sorted device ids from `devices`.
- Subscribes to `queryKeys.deviceStatuses(ids)` with a no-network `queryFn` that returns existing cache (or `{}`) — same pattern as `useDeviceStatusSlice`.
- Effects: when `devices` identity/content from a successful fetch changes, call `seedStatusesFromDevices`.
- Returns `{ data: statusMap, dataUpdatedAt }` (no `isFetching` from status API). Loading UI for the list stays tied to families/devices only.

### DashboardView changes

- Remove `useDeviceStatusesQuery` import/usage and `statusesEnabled` gating for REST.
- Wire `useDeviceStatusesFromDevices(devices)`.
- Keep `useDeviceRealtimeSync` when devices tab is active and `userApikey` is known.
- Refresh: `refetchDevices()` only; reseed happens when new devices data arrives.
- Alert copy: reflect seed-from-list + live WebSocket (no “โหลดสถานะครั้งแรกจาก API”).
- Drop meter `statusLoading` / `statusFetching` driven by REST; cards use seeded/`itemData` fallbacks already in `MeterDeviceCard`.

### Compatibility

- `applyDeviceStatusPush` / `patchDeviceInStatusCaches` / `useDeviceStatusSlice` keep working because the cache key shape is unchanged.
- Switch optimistic toggle guards continue to apply to WS merges.

## Risks / mitigations

| Risk | Mitigation |
|------|------------|
| Device list `params` incomplete vs status API | Accepted; WS fills in as devices report; cards already fall back to `itemData` |
| Reseed overwrites newer WS data during refresh | Accepted per product choice; refresh intentionally resets from list |
| Double seed on Strict Mode | Seed with same map is idempotent; avoid depending on side effects for network |

## Success criteria

- Opening dashboard devices tab: no network call to device status endpoints.
- After devices load, cards show online/params from `itemData` immediately.
- WebSocket updates still change UI without refresh.
- Refresh reloads devices and resets status cache from new list payload.

## Follow-up (shipped): `d_seq` dedupe on status cards

Measurement pushes often include top-level WebSocket `d_seq` (alongside `action` / `deviceid` / `params`).

- `parseDevicePushMessage` reads `d_seq` → `applyDeviceStatusPush`.
- If `d_seq` equals the last applied value for that device → **do not** update the `deviceStatuses` cache / meter cards (and do not bump `dataUpdatedAt`).
- New `d_seq` → merge params and show.
- Messages without `d_seq` still apply (switches, online, etc.).
- Last seq is remembered per device (module map) so dedupe survives React Query key remounts.
- **Monitor tab does not filter** these frames; it highlights duplicates for debugging instead.

See `product.md`, root `README.md`, and `docs/superpowers/specs/2026-08-06-ws-traffic-monitor-design.md`.
