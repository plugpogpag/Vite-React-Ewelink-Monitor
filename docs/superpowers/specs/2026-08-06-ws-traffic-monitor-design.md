# Dashboard WebSocket traffic monitor

**Date:** 2026-08-06  
**Status:** Approved (2026-08-06) — implemented  
**Scope:** Popup dashboard (`DashboardView`) + shared realtime WebSocket (`ewelinkRealtime`)

## Problem

The popup already keeps a live eWeLink dispatch WebSocket while the devices tab is open (`useDeviceRealtimeSync` → `subscribeEwelinkRealtime`). Updates apply to the device status cache, but **raw frames are not visible**. Debugging handshake, control echoes, and unexpected pushes requires DevTools or console logs.

The user wants an in-popup **Monitor** tab that shows raw WebSocket JSON for both directions.

## Goals

- Add a third popup Segmented tab: `อุปกรณ์ | บิล | Monitor`.
- Show a **terminal-style** live log of every inbound and outbound frame on the shared realtime socket (raw string; pretty-print JSON when parseable).
- Include handshake (`userOnline`), auth reply, device pushes, control `update` sends/acks, and `ping` / `pong`.
- Keep a single shared connection (no second socket).
- Keep the socket open while either `devices` or `monitor` tab is active.

## Non-goals

- Filter / search / export to file.
- Persisting logs across popup close.
- Capturing the separate request/response WebSocket in `ewelinkWs.ts` (billing / `getHoursKwh` one-shots) in v1.
- Changing parse/apply behavior of device status pushes.
- Mock replay or message injection UI.

## Design

### Architecture

```
DashboardView tabs: devices | billing | monitor
       │
       ├─ useDeviceRealtimeSync(enabled when devices|monitor + apikey)
       │         │
       │         ▼
       │  subscribeEwelinkRealtime ──► shared WebSocket
       │         │
       │         ├─ onmessage ──► append traffic (in) ──► parseDevicePush → cache
       │         └─ sendFrame(ws, data) ──► append traffic (out) → ws.send
       │
       └─ Monitor tab ──► useWsTrafficLog ──► WsMonitorPanel (terminal UI)
```

Instrument traffic **inside** `ewelinkRealtime.ts` so every path that uses `sharedWs` (including `sendEwelinkDeviceUpdate`) is logged without duplicating sockets.

### Traffic log module (same file or small colocated helper)

Types:

```ts
type WsTrafficDirection = 'in' | 'out';

type WsTrafficEntry = {
  id: string;       // monotonic string id
  ts: number;       // Date.now()
  direction: WsTrafficDirection;
  raw: string;      // exact frame text
};
```

API:

| Function | Behavior |
|----------|----------|
| `appendWsTraffic(direction, raw)` | Push entry; drop oldest when length > **150** |
| `getWsTrafficSnapshot()` | Return copy of current buffer |
| `clearWsTraffic()` | Empty buffer; notify subscribers |
| `subscribeWsTraffic(listener)` | `listener(entry \| null)` on each append (`entry`) or clear (`null`); returns unsubscribe |
| `getWsConnectionState()` | `'idle' \| 'connecting' \| 'open' \| 'closed'` |
| `subscribeWsConnectionState(listener)` | `listener(state)` on change; returns unsubscribe |

Connection state updates at start of `openSharedSession` (`connecting`), auth success (`open`), and close/fail (`closed` / back to `idle` when no subscribers).

### Instrumentation points

1. **Inbound** — in `ws.onmessage`, after string coercion and before early returns for business logic: log every string frame, including `'pong'`. Do not log non-string binary (none expected).
2. **Outbound** — wrap `WebSocket.prototype.send` is **not** used. Prefer a local `sendFrame(ws, data: string)` used for:
   - `userOnline` JSON
   - interval `ping`
   - `sendEwelinkDeviceUpdate` payload
3. Auth failures / connection errors are not WS frames; show via connection state + optional one-line Alert in the panel if connect keeps failing (`scheduleReconnect` already logs to console). No requirement to mirror console warnings into the traffic list.

### Hook: `useWsTrafficLog`

- On mount: seed entries from `getWsTrafficSnapshot()`, seed `connectionState` from `getWsConnectionState()`, subscribe to both traffic and connection-state channels.
- On append: set entries from a fresh `getWsTrafficSnapshot()` (avoids client/server drift).
- On clear notification (`null`): set entries to `[]`.
- Return `{ entries, connectionState, clear }` where `clear` calls `clearWsTraffic()`.

### UI: `WsMonitorPanel`

Terminal layout (approved option A):

- Header row: connection status (dot + label) · message count · optional `N d_seq ซ้ำ` · **ล้าง** button.
- Scrollable panel: dark background (`#0f1419` or theme token if available), monospace, ~11–12px.
- Each entry: `IN` (cyan) / `OUT` (green) · `HH:mm:ss` · body.
- Body: if `raw` parses as JSON, `JSON.stringify(parsed, null, 2)`; else show raw (`ping` / `pong`).
- Newest at bottom; auto-scroll to bottom when a new entry arrives **unless** the user has scrolled up (sticky-bottom heuristic).
- Empty state: short Thai copy e.g. “ยังไม่มี message — เปิดแท็บอุปกรณ์หรือรอการเชื่อมต่อ”.
- **`d_seq` duplicate highlight (post-ship):** still show **all** frames. For inbound JSON with top-level `d_seq` equal to the previous inbound `d_seq` for the same `deviceid`, highlight the whole row (gold tint / left border) and label `d_seq ซ้ำ`. Helper: `findDuplicateDSeqEntryIds` in `ewelinkWsTraffic.ts`. Do **not** filter/hide. Outbound and frames without `d_seq` are not marked.

### DashboardView changes

- Extend `PopupTab` with `'monitor'`.
- Segmented options: อุปกรณ์ / บิล / Monitor.
- `useDeviceRealtimeSync(enabled)` when `(tab === 'devices' || tab === 'monitor') && !devicesLoading && Boolean(wsUserApikey)`.
  - Apikey still resolved from devices list; if user opens Monitor before devices load, wait until apikey exists (show spinning / “รอรายการอุปกรณ์…”).
- Lazy-load `WsMonitorPanel` like billing summary (optional; panel is small — eager import also fine). Prefer eager for snappy tab switch unless bundle concern appears.

### Data retention & privacy

- In-memory only for the lifetime of the popup page JS context.
- **Keep** the traffic buffer when switching among devices / billing / monitor (including when the WS disconnects on billing).
- **Clear** only when the user clicks ล้าง, or when the popup document unloads (module state is gone).
- Do **not** auto-clear on unsubscribe / reconnect; new frames append after old ones.
- Frames may contain tokens/apikeys (`userOnline`). Acceptable for a local debug monitor in a personal extension; do not sync to storage or remote.

## Components / files (expected)

| Path | Change |
|------|--------|
| `src/utils/ewelinkRealtime.ts` | Traffic buffer + send helper + instrumentation + connection state |
| `src/hooks/useWsTrafficLog.ts` | New |
| `src/pages/popup/WsMonitorPanel.tsx` | New terminal UI |
| `src/pages/popup/DashboardView.tsx` | Tab + sync enable + render panel |
| `src/utils/ewelinkRealtime.traffic.test.ts` (or similar) | Ring buffer overflow, clear, subscribe |

## Error handling

| Case | Behavior |
|------|----------|
| WS not connected | Panel shows `closed` / `idle` / `connecting`; empty or stale log |
| Malformed JSON inbound | Still logged as raw string |
| Rapid reconnect | New session continues appending; no auto-clear |
| Buffer full | Drop oldest silently |

## Testing

- Unit: ring buffer max 150; clear notifies; snapshot isolation (mutating returned array does not corrupt store).
- Manual: open Monitor, confirm `userOnline` OUT + auth IN; toggle switch on devices tab then return to Monitor — see OUT `update` and IN echo; ล้าง empties; leave for billing then return — reconnect behavior acceptable.

## Risks / mitigations

| Risk | Mitigation |
|------|------------|
| Missing OUT from `sendEwelinkDeviceUpdate` | Centralize on `sendFrame` |
| Auto-scroll fights user reading history | Disable follow when scrolled away from bottom |
| Popup memory with large JSON | Cap 150 entries; store raw string only |
| Token visible in UI | Local-only debug; documented non-goal to redact in v1 |

## Acceptance

1. Third tab **Monitor** visible on popup dashboard.
2. While Monitor (or devices) is open and authed, new WS frames appear as raw/pretty JSON with IN/OUT.
3. Ping/pong and handshake included.
4. ล้าง clears the list.
5. No second WebSocket to eWeLink for this feature.
6. Duplicate inbound `d_seq` (same device as previous) remains visible and is highlighted; non-duplicates are not highlighted.

## Follow-up (shipped)

- Highlight duplicate `d_seq` rows in Monitor without filtering — see UI section above and `product.md` / root `README.md`.
- Device-card status path separately **skips applying** duplicate `d_seq` to the UI cache (`applyDeviceStatusPush`) so meters do not flicker; Monitor stays the place to observe raw duplicates.
