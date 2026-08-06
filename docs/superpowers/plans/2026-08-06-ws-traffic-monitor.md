# WebSocket Traffic Monitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a popup dashboard **Monitor** tab that shows a live terminal-style log of every inbound/outbound frame on the shared eWeLink realtime WebSocket.

**Architecture:** A pure in-memory ring buffer (`ewelinkWsTraffic.ts`) records frames. `ewelinkRealtime.ts` instruments `onmessage` and routes all sends through `sendFrame`, and exposes connection-state subscribe APIs. `useWsTrafficLog` bridges the buffer into React; `WsMonitorPanel` renders the terminal UI; `DashboardView` adds the third tab and keeps the shared socket open on devices + monitor.

**Tech Stack:** React 19, TypeScript, Ant Design 6, Vitest, existing `ewelinkRealtime` shared socket.

## Global Constraints

- Spec: [`docs/superpowers/specs/2026-08-06-ws-traffic-monitor-design.md`](../specs/2026-08-06-ws-traffic-monitor-design.md)
- Single shared WebSocket — do **not** open a second connection for the monitor
- Capture **both** IN and OUT raw strings (including `ping` / `pong` / handshake)
- Ring buffer max **150** entries; drop oldest silently
- Buffer survives tab switches within the popup; clear only via ล้าง or popup unload
- Do **not** instrument `ewelinkWs.ts` one-shot sockets in v1
- UI copy in Thai where user-facing
- Do **not** commit unless the user explicitly asks (skip commit steps by default; this workspace may have no `.git`)

## File map

| File | Role |
|------|------|
| `src/utils/ewelinkWsTraffic.ts` | Ring buffer + subscribe/clear API |
| `src/utils/ewelinkWsTraffic.test.ts` | Unit tests for buffer |
| `src/utils/ewelinkRealtime.ts` | `sendFrame`, inbound log, connection state |
| `src/hooks/useWsTrafficLog.ts` | React bridge |
| `src/pages/popup/WsMonitorPanel.tsx` | Terminal UI |
| `src/pages/popup/DashboardView.tsx` | Tab + enable sync on monitor |

---

### Task 1: Traffic ring buffer module

**Files:**
- Create: `src/utils/ewelinkWsTraffic.ts`
- Create: `src/utils/ewelinkWsTraffic.test.ts`

**Interfaces:**
- Consumes: nothing from other new modules
- Produces:
  - `export type WsTrafficDirection = 'in' | 'out'`
  - `export type WsTrafficEntry = { id: string; ts: number; direction: WsTrafficDirection; raw: string }`
  - `export const WS_TRAFFIC_MAX = 150`
  - `appendWsTraffic(direction: WsTrafficDirection, raw: string): WsTrafficEntry`
  - `getWsTrafficSnapshot(): WsTrafficEntry[]`
  - `clearWsTraffic(): void`
  - `subscribeWsTraffic(listener: (entry: WsTrafficEntry | null) => void): () => void`
  - `resetWsTrafficForTests(): void` (clear buffer + listeners — tests only)

- [ ] **Step 1: Write the failing test**

Create `src/utils/ewelinkWsTraffic.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appendWsTraffic,
  clearWsTraffic,
  getWsTrafficSnapshot,
  resetWsTrafficForTests,
  subscribeWsTraffic,
  WS_TRAFFIC_MAX,
} from '@/utils/ewelinkWsTraffic';

afterEach(() => {
  resetWsTrafficForTests();
});

describe('ewelinkWsTraffic', () => {
  it('appends entries and snapshot returns a copy', () => {
    const a = appendWsTraffic('out', 'ping');
    const b = appendWsTraffic('in', 'pong');
    expect(a.direction).toBe('out');
    expect(a.raw).toBe('ping');
    expect(typeof a.id).toBe('string');
    expect(typeof a.ts).toBe('number');

    const snap = getWsTrafficSnapshot();
    expect(snap).toEqual([a, b]);
    snap.pop();
    expect(getWsTrafficSnapshot()).toHaveLength(2);
  });

  it(`drops oldest when length exceeds ${WS_TRAFFIC_MAX}`, () => {
    for (let i = 0; i < WS_TRAFFIC_MAX + 5; i += 1) {
      appendWsTraffic('in', String(i));
    }
    const snap = getWsTrafficSnapshot();
    expect(snap).toHaveLength(WS_TRAFFIC_MAX);
    expect(snap[0]!.raw).toBe('5');
    expect(snap[snap.length - 1]!.raw).toBe(String(WS_TRAFFIC_MAX + 4));
  });

  it('notifies subscribers on append and clear (null)', () => {
    const listener = vi.fn();
    const unsub = subscribeWsTraffic(listener);
    const entry = appendWsTraffic('in', '{"error":0}');
    expect(listener).toHaveBeenCalledWith(entry);
    clearWsTraffic();
    expect(listener).toHaveBeenCalledWith(null);
    expect(getWsTrafficSnapshot()).toEqual([]);
    unsub();
    appendWsTraffic('out', 'ping');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/utils/ewelinkWsTraffic.test.ts`

Expected: FAIL — module not found / cannot resolve `@/utils/ewelinkWsTraffic`

- [ ] **Step 3: Write minimal implementation**

Create `src/utils/ewelinkWsTraffic.ts`:

```ts
export type WsTrafficDirection = 'in' | 'out';

export type WsTrafficEntry = {
  id: string;
  ts: number;
  direction: WsTrafficDirection;
  raw: string;
};

export const WS_TRAFFIC_MAX = 150;

type TrafficListener = (entry: WsTrafficEntry | null) => void;

let seq = 0;
const buffer: WsTrafficEntry[] = [];
const listeners = new Set<TrafficListener>();

function notify(entry: WsTrafficEntry | null) {
  for (const fn of listeners) fn(entry);
}

export function appendWsTraffic(
  direction: WsTrafficDirection,
  raw: string,
): WsTrafficEntry {
  seq += 1;
  const entry: WsTrafficEntry = {
    id: String(seq),
    ts: Date.now(),
    direction,
    raw,
  };
  buffer.push(entry);
  if (buffer.length > WS_TRAFFIC_MAX) {
    buffer.splice(0, buffer.length - WS_TRAFFIC_MAX);
  }
  notify(entry);
  return entry;
}

export function getWsTrafficSnapshot(): WsTrafficEntry[] {
  return buffer.slice();
}

export function clearWsTraffic(): void {
  buffer.length = 0;
  notify(null);
}

export function subscribeWsTraffic(listener: TrafficListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper — empties buffer and listener set. */
export function resetWsTrafficForTests(): void {
  buffer.length = 0;
  listeners.clear();
  seq = 0;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/utils/ewelinkWsTraffic.test.ts`

Expected: PASS (3 tests)

- [ ] **Step 5: Commit** (skip unless user asks)

```bash
git add src/utils/ewelinkWsTraffic.ts src/utils/ewelinkWsTraffic.test.ts
git commit -m "$(cat <<'EOF'
feat: add WebSocket traffic ring buffer for popup monitor

EOF
)"
```

---

### Task 2: Instrument shared realtime socket

**Files:**
- Modify: `src/utils/ewelinkRealtime.ts`

**Interfaces:**
- Consumes: `appendWsTraffic` from `@/utils/ewelinkWsTraffic`
- Produces:
  - `export type WsConnectionState = 'idle' | 'connecting' | 'open' | 'closed'`
  - `getWsConnectionState(): WsConnectionState`
  - `subscribeWsConnectionState(listener: (state: WsConnectionState) => void): () => void`
  - Internal `sendFrame(ws: WebSocket, data: string): void` — appends OUT then `ws.send(data)`
  - All previous exports unchanged in signature

- [ ] **Step 1: Add connection-state helpers + sendFrame near top of module (after sharedWs declarations)**

```ts
import { appendWsTraffic } from '@/utils/ewelinkWsTraffic';

export type WsConnectionState = 'idle' | 'connecting' | 'open' | 'closed';

let connectionState: WsConnectionState = 'idle';
const connectionListeners = new Set<(state: WsConnectionState) => void>();

export function getWsConnectionState(): WsConnectionState {
  return connectionState;
}

export function subscribeWsConnectionState(
  listener: (state: WsConnectionState) => void,
): () => void {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

function setConnectionState(next: WsConnectionState) {
  if (connectionState === next) return;
  connectionState = next;
  for (const fn of connectionListeners) fn(next);
}

function sendFrame(ws: WebSocket, data: string): void {
  appendWsTraffic('out', data);
  ws.send(data);
}
```

- [ ] **Step 2: Log inbound frames and use sendFrame for outbound**

In `startEwelinkRealtimeSession` `ws.onopen`:

```ts
ws.onopen = () => {
  const ts = Date.now();
  sendFrame(
    ws!,
    JSON.stringify({
      action: 'userOnline',
      at: token,
      apikey: userApikey,
      appid: appId,
      nonce: randomNonce(8),
      ts: Math.floor(ts / 1000),
      userAgent: 'app',
      sequence: String(ts),
      version: 8,
    }),
  );
};
```

In `ws.onmessage`, log string frames first (including `'pong'`), then keep existing logic:

```ts
ws.onmessage = (event) => {
  if (typeof event.data !== 'string') return;
  appendWsTraffic('in', event.data);
  if (event.data === 'pong') return;

  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(event.data) as Record<string, unknown>;
  } catch {
    return;
  }
  // ... existing auth + parseDevicePushMessage logic unchanged
};
```

Replace ping interval send:

```ts
pingInterval = setInterval(() => {
  if (ws?.readyState === WebSocket.OPEN) sendFrame(ws, 'ping');
}, 50_000);
```

In `sendEwelinkDeviceUpdate`, replace `ws.send(JSON.stringify(...))` with:

```ts
sendFrame(
  ws,
  JSON.stringify({
    action: 'update',
    apikey: options.deviceApikey,
    selfApikey,
    deviceid: options.deviceId,
    params: options.params,
    userAgent: 'app',
    sequence,
  }),
);
```

- [ ] **Step 3: Drive connection state from shared session lifecycle**

In `openSharedSession`, at start (after the early return check for existing session / empty subscribers):

```ts
setConnectionState('connecting');
```

On auth success path inside `.then` after `disconnectWs = disconnect`:

```ts
setConnectionState('open');
```

On `onClose` callback (before `scheduleReconnect`):

```ts
setConnectionState('closed');
```

In `.catch` before `scheduleReconnect`:

```ts
setConnectionState('closed');
```

When last subscriber leaves in `subscribeEwelinkRealtime` cleanup (after disconnect):

```ts
setConnectionState('idle');
```

Also set `idle` when subscribers hit 0 before opening, if applicable.

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`

Expected: PASS (no new errors)

- [ ] **Step 5: Commit** (skip unless user asks)

```bash
git add src/utils/ewelinkRealtime.ts
git commit -m "$(cat <<'EOF'
feat: log shared eWeLink WS frames and connection state

EOF
)"
```

---

### Task 3: `useWsTrafficLog` hook

**Files:**
- Create: `src/hooks/useWsTrafficLog.ts`

**Interfaces:**
- Consumes:
  - `clearWsTraffic`, `getWsTrafficSnapshot`, `subscribeWsTraffic`, `WsTrafficEntry` from `@/utils/ewelinkWsTraffic`
  - `getWsConnectionState`, `subscribeWsConnectionState`, `WsConnectionState` from `@/utils/ewelinkRealtime`
- Produces:
  - `useWsTrafficLog(): { entries: WsTrafficEntry[]; connectionState: WsConnectionState; clear: () => void }`

- [ ] **Step 1: Implement hook**

Create `src/hooks/useWsTrafficLog.ts`:

```ts
import { useEffect, useState } from 'react';
import {
  getWsConnectionState,
  subscribeWsConnectionState,
  type WsConnectionState,
} from '@/utils/ewelinkRealtime';
import {
  clearWsTraffic,
  getWsTrafficSnapshot,
  subscribeWsTraffic,
  type WsTrafficEntry,
} from '@/utils/ewelinkWsTraffic';

export function useWsTrafficLog(): {
  entries: WsTrafficEntry[];
  connectionState: WsConnectionState;
  clear: () => void;
} {
  const [entries, setEntries] = useState<WsTrafficEntry[]>(() =>
    getWsTrafficSnapshot(),
  );
  const [connectionState, setConnectionState] = useState<WsConnectionState>(() =>
    getWsConnectionState(),
  );

  useEffect(() => {
    setEntries(getWsTrafficSnapshot());
    const unsubTraffic = subscribeWsTraffic((entry) => {
      if (entry === null) {
        setEntries([]);
        return;
      }
      setEntries(getWsTrafficSnapshot());
    });
    setConnectionState(getWsConnectionState());
    const unsubConn = subscribeWsConnectionState(setConnectionState);
    return () => {
      unsubTraffic();
      unsubConn();
    };
  }, []);

  return {
    entries,
    connectionState,
    clear: clearWsTraffic,
  };
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`

Expected: PASS

- [ ] **Step 3: Commit** (skip unless user asks)

```bash
git add src/hooks/useWsTrafficLog.ts
git commit -m "$(cat <<'EOF'
feat: add useWsTrafficLog hook for Monitor tab

EOF
)"
```

---

### Task 4: `WsMonitorPanel` terminal UI

**Files:**
- Create: `src/pages/popup/WsMonitorPanel.tsx`

**Interfaces:**
- Consumes: `useWsTrafficLog` from `@/hooks/useWsTrafficLog`; `Button`, `Space`, `Typography` from `antd`; `dayjs` (project already uses it)
- Produces: default export `WsMonitorPanel`

- [ ] **Step 1: Implement panel**

Create `src/pages/popup/WsMonitorPanel.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react';
import { Button, Space, Typography } from 'antd';
import dayjs from 'dayjs';
import { useWsTrafficLog } from '@/hooks/useWsTrafficLog';
import type { WsConnectionState } from '@/utils/ewelinkRealtime';
import type { WsTrafficEntry } from '@/utils/ewelinkWsTraffic';

const { Text } = Typography;

const TERMINAL_BG = '#0f1419';
const TERMINAL_FG = '#c8d0d8';
const IN_COLOR = '#4fc3f7';
const OUT_COLOR = '#6bcb77';

function formatBody(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function statusLabel(state: WsConnectionState): string {
  switch (state) {
    case 'open':
      return 'Connected';
    case 'connecting':
      return 'Connecting…';
    case 'closed':
      return 'Disconnected';
    default:
      return 'Idle';
  }
}

function statusColor(state: WsConnectionState): string {
  switch (state) {
    case 'open':
      return OUT_COLOR;
    case 'connecting':
      return '#ffc107';
    case 'closed':
      return '#e53935';
    default:
      return '#6a7a88';
  }
}

function EntryView({ entry }: { entry: WsTrafficEntry }) {
  const dirColor = entry.direction === 'in' ? IN_COLOR : OUT_COLOR;
  const dir = entry.direction === 'in' ? 'IN' : 'OUT';
  return (
    <div
      style={{
        borderBottom: '1px solid #243039',
        padding: '6px 0',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}
    >
      <span style={{ color: dirColor, fontWeight: 600 }}>{dir}</span>{' '}
      <span style={{ color: '#6a7a88' }}>{dayjs(entry.ts).format('HH:mm:ss')}</span>
      {'\n'}
      {formatBody(entry.raw)}
    </div>
  );
}

export default function WsMonitorPanel() {
  const { entries, connectionState, clear } = useWsTrafficLog();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const [userPinned, setUserPinned] = useState(false);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 40;
    stickToBottomRef.current = atBottom;
    setUserPinned(!atBottom);
  };

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [entries]);

  return (
    <Space direction="vertical" size="small" style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 12 }}>
          <span style={{ color: statusColor(connectionState) }}>●</span>{' '}
          {statusLabel(connectionState)} · {entries.length} msgs
          {userPinned ? ' · paused scroll' : ''}
        </Text>
        <Button size="small" onClick={clear}>
          ล้าง
        </Button>
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        style={{
          background: TERMINAL_BG,
          color: TERMINAL_FG,
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontSize: 11,
          lineHeight: 1.4,
          borderRadius: 8,
          padding: 10,
          maxHeight: 420,
          overflow: 'auto',
          minHeight: 200,
        }}
      >
        {entries.length === 0 ? (
          <Text style={{ color: '#6a7a88', fontSize: 12 }}>
            ยังไม่มี message — เปิดแท็บอุปกรณ์หรือรอการเชื่อมต่อ
          </Text>
        ) : (
          entries.map((e) => <EntryView key={e.id} entry={e} />)
        )}
      </div>
    </Space>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`

Expected: PASS

- [ ] **Step 3: Commit** (skip unless user asks)

```bash
git add src/pages/popup/WsMonitorPanel.tsx
git commit -m "$(cat <<'EOF'
feat: add terminal WsMonitorPanel UI

EOF
)"
```

---

### Task 5: Wire Monitor tab in `DashboardView`

**Files:**
- Modify: `src/pages/popup/DashboardView.tsx`

**Interfaces:**
- Consumes: default `WsMonitorPanel` from `@/pages/popup/WsMonitorPanel`
- Produces: tab value `'monitor'` renders panel; realtime enabled for devices + monitor

- [ ] **Step 1: Extend tab type and Segmented options**

Change:

```ts
type PopupTab = 'devices' | 'billing' | 'monitor';
```

Import panel (eager):

```ts
import WsMonitorPanel from '@/pages/popup/WsMonitorPanel';
```

Update Segmented `options`:

```ts
options={[
  { label: 'อุปกรณ์', value: 'devices' },
  { label: 'บิล', value: 'billing' },
  { label: 'Monitor', value: 'monitor' },
]}
```

- [ ] **Step 2: Keep WS alive on Monitor + render panel**

Change realtime enable:

```ts
useDeviceRealtimeSync(
  (tab === 'devices' || tab === 'monitor') &&
    !devicesLoading &&
    Boolean(wsUserApikey),
  wsUserApikey,
);
```

In the render branch after Segmented, structure as:

```tsx
{tab === 'billing' ? (
  <Suspense fallback={<BillingTabFallback />}>
    <BillingPopupSummary />
  </Suspense>
) : tab === 'monitor' ? (
  !wsUserApikey && (listLoading || devicesLoading) ? (
    <div style={{ textAlign: 'center', padding: 24 }}>
      <Spin tip="รอรายการอุปกรณ์…" />
    </div>
  ) : (
    <WsMonitorPanel />
  )
) : (
  <>
    {/* existing devices tab content unchanged */}
  </>
)}
```

- [ ] **Step 3: Typecheck + unit tests**

Run:

```bash
npm run typecheck
npm test -- src/utils/ewelinkWsTraffic.test.ts
```

Expected: both PASS

- [ ] **Step 4: Manual check**

1. `npm run dev` → load extension popup
2. Open **Monitor** — expect `Connecting…` then `Connected`, OUT `userOnline`, IN auth reply
3. Switch to **อุปกรณ์**, toggle a switch, return to **Monitor** — expect OUT `update` + IN echo
4. Click **ล้าง** — list empty
5. Confirm only one realtime session (no duplicate connect spam in console)

- [ ] **Step 5: Commit** (skip unless user asks)

```bash
git add src/pages/popup/DashboardView.tsx
git commit -m "$(cat <<'EOF'
feat: add Monitor tab for WebSocket traffic on dashboard

EOF
)"
```

- [ ] **Step 6: Mark spec approved**

In `docs/superpowers/specs/2026-08-06-ws-traffic-monitor-design.md`, set:

```md
**Status:** Approved (2026-08-06) — implemented
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Third tab Monitor | Task 5 |
| Terminal IN/OUT raw/pretty JSON | Task 4 |
| Handshake, pushes, update, ping/pong | Task 2 |
| Single shared socket | Task 2 + Task 5 (enable on devices\|monitor) |
| Ring buffer 150 | Task 1 |
| clear / no persist | Task 1 + Task 4 |
| Connection state chip | Task 2 + Task 3 + Task 4 |
| Auto-scroll with sticky-bottom | Task 4 |
| Unit tests buffer | Task 1 |
| Not instrumenting `ewelinkWs.ts` | (intentional omission) |

## Plan self-review

1. **Spec coverage:** All acceptance criteria mapped to tasks above.
2. **Placeholders:** None — full code in steps.
3. **Types:** `WsTrafficEntry` / `WsConnectionState` names consistent across Tasks 1–4.
