import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import {
  DEFAULT_LAN_HOST,
  DEFAULT_LAN_PORT,
  LAN_CACHE_KEY,
  LAN_FRESH_MS,
  LAN_SETTINGS_KEY,
  agentBaseUrl,
  agentOriginPatterns,
  agentWsUrl,
  cachedThingsToDevices,
  defaultLanSettings,
  ensureAgentHostPermission,
  getDeviceCache,
  getLanSettings,
  isAllowedLanAgentHost,
  isLoopbackAgentHost,
  keysFromCachedThings,
  dispatchLanAgentMessage,
  lanCommand,
  mergeCachedThingsWithManualKeys,
  resetLanAgentSocketForTests,
  setLanAgentSocket,
  normalizeAgentHost,
  parseLanDevicesMessage,
  pickDeviceSource,
  setDeviceCache,
  setLanSettings,
  thingFromItemData,
} from '@/utils/lanTransport';
import {
  getWsTrafficSnapshot,
  resetWsTrafficForTests,
} from '@/utils/ewelinkWsTraffic';
import type { EwelinkDevice } from '@/utils/api';

describe('pickDeviceSource', () => {
  const fresh = { deviceid: 'a', params: {}, updatedAt: 1_000, online: true };

  it('cloud mode always cloud', () => {
    expect(pickDeviceSource('cloud', fresh, 1_000)).toBe('cloud');
  });

  it('lan mode always lan', () => {
    expect(pickDeviceSource('lan', undefined, 1_000)).toBe('lan');
  });

  it('auto uses lan when snapshot is fresh', () => {
    expect(pickDeviceSource('auto', fresh, 1_000 + LAN_FRESH_MS - 1)).toBe('lan');
  });

  it('auto uses cloud when snapshot stale or missing', () => {
    expect(pickDeviceSource('auto', fresh, 1_000 + LAN_FRESH_MS + 1)).toBe('cloud');
    expect(pickDeviceSource('auto', undefined, 2_000)).toBe('cloud');
  });
});

describe('agent host helpers', () => {
  it('normalizeAgentHost strips URL junk and maps localhost', () => {
    expect(normalizeAgentHost(undefined)).toBe(DEFAULT_LAN_HOST);
    expect(normalizeAgentHost('')).toBe(DEFAULT_LAN_HOST);
    expect(normalizeAgentHost(' localhost ')).toBe(DEFAULT_LAN_HOST);
    expect(normalizeAgentHost('http://192.168.1.50:18721/v1')).toBe('192.168.1.50');
    expect(normalizeAgentHost('RaspberryPi.local')).toBe('raspberrypi.local');
  });

  it('isAllowedLanAgentHost allows private LAN only', () => {
    expect(isAllowedLanAgentHost('127.0.0.1')).toBe(true);
    expect(isAllowedLanAgentHost('10.0.0.8')).toBe(true);
    expect(isAllowedLanAgentHost('172.16.1.2')).toBe(true);
    expect(isAllowedLanAgentHost('192.168.1.50')).toBe(true);
    expect(isAllowedLanAgentHost('raspberrypi.local')).toBe(true);
    expect(isAllowedLanAgentHost('8.8.8.8')).toBe(false);
    expect(isAllowedLanAgentHost('0.0.0.0')).toBe(false);
    expect(isAllowedLanAgentHost('example.com')).toBe(false);
    expect(isLoopbackAgentHost('localhost')).toBe(true);
    expect(isLoopbackAgentHost('192.168.1.50')).toBe(false);
  });

  it('agentBaseUrl / agentWsUrl use agentHost', () => {
    expect(agentBaseUrl()).toBe(`http://${DEFAULT_LAN_HOST}:${DEFAULT_LAN_PORT}`);
    expect(agentBaseUrl({ agentHost: '192.168.1.50', agentPort: DEFAULT_LAN_PORT })).toBe(
      `http://192.168.1.50:${DEFAULT_LAN_PORT}`,
    );
    expect(
      agentWsUrl({
        mode: 'lan',
        agentHost: '192.168.1.50',
        agentPort: DEFAULT_LAN_PORT,
        fallbackHost: '',
        token: 'ab/c+',
        manualKeys: {},
      }),
    ).toBe(`ws://192.168.1.50:${DEFAULT_LAN_PORT}/v1/ws?token=${encodeURIComponent('ab/c+')}`);
    expect(agentOriginPatterns('192.168.1.50')).toEqual([
      `http://192.168.1.50:${DEFAULT_LAN_PORT}/*`,
      `ws://192.168.1.50:${DEFAULT_LAN_PORT}/*`,
    ]);
  });
});

describe('Tailscale hosts', () => {
  it('allows 100.64/10 and *.ts.net, rejects other 100.x', () => {
    expect(isAllowedLanAgentHost('100.101.102.103')).toBe(true);
    expect(isAllowedLanAgentHost('pi.tail1234.ts.net')).toBe(true);
    expect(isAllowedLanAgentHost('100.128.0.1')).toBe(false);
    expect(isAllowedLanAgentHost('100.63.0.1')).toBe(false);
  });
});

describe('ensureAgentHostPermission', () => {
  it('skips chrome.permissions for loopback', async () => {
    await expect(
      ensureAgentHostPermission({ agentHost: '127.0.0.1', agentPort: DEFAULT_LAN_PORT }),
    ).resolves.toBeUndefined();
  });

  it('rejects public hosts before requesting permission', async () => {
    await expect(
      ensureAgentHostPermission({ agentHost: '8.8.8.8', agentPort: DEFAULT_LAN_PORT }),
    ).rejects.toThrow(/โฮสต์ agent/);
  });

  it('requests optional origins for a private IP', async () => {
    const request = vi.fn(async () => true);
    const original = chrome.permissions;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (chrome as any).permissions = { request };
    try {
      await ensureAgentHostPermission({
        agentHost: '192.168.1.50',
        agentPort: DEFAULT_LAN_PORT,
      });
      expect(request).toHaveBeenCalledWith({
        origins: agentOriginPatterns('192.168.1.50'),
      });
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (chrome as any).permissions = original;
    }
  });
});

describe('lanCommand traffic log', () => {
  afterEach(() => {
    resetWsTrafficForTests();
    resetLanAgentSocketForTests();
    vi.unstubAllGlobals();
  });

  it('sends on open LAN WS and skips HTTP', async () => {
    const sent: string[] = [];
    const ws = {
      readyState: 1,
      send(data: string) {
        sent.push(data);
      },
    } as unknown as WebSocket;
    setLanAgentSocket(ws);

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const p = lanCommand(
      { ...defaultLanSettings(), mode: 'lan', token: 't' },
      'dev1',
      'switch',
      { switch: 'on' },
    );
    expect(sent).toHaveLength(1);
    const out = JSON.parse(sent[0]!) as { id: string; deviceid: string; command: string; data: unknown };
    expect(out).toMatchObject({
      deviceid: 'dev1',
      command: 'switch',
      data: { switch: 'on' },
    });
    expect(typeof out.id).toBe('string');

    expect(dispatchLanAgentMessage(JSON.stringify({ id: out.id, ok: true, result: { status: 200 } }))).toBeNull();
    await p;
    expect(fetchMock).not.toHaveBeenCalled();

    const snap = getWsTrafficSnapshot();
    expect(snap[0]?.direction).toBe('out');
    expect(JSON.parse(snap[0]!.raw)).toMatchObject({
      id: out.id,
      deviceid: 'dev1',
      command: 'switch',
    });
  });

  it('rejects when WS command reply is not ok', async () => {
    const sent: string[] = [];
    setLanAgentSocket({
      readyState: 1,
      send(data: string) {
        sent.push(data);
      },
    } as unknown as WebSocket);

    const p = lanCommand(
      { ...defaultLanSettings(), mode: 'lan', token: 't' },
      'dev1',
      'switch',
      { switch: 'off' },
    );
    const out = JSON.parse(sent[0]!) as { id: string };
    dispatchLanAgentMessage(JSON.stringify({ id: out.id, ok: false, error: 'device_not_found' }));
    await expect(p).rejects.toThrow(/device_not_found/);
  });

  it.each([
    ['old agent', { ok: true }, 200, { status: 200, body: { error: 400 } }, 'error 400'],
    ['new agent', { ok: false, error: 'device_rejected' }, 502, { status: 200, body: { error: 400 } }, 'error 400'],
    ['device HTTP error', { ok: true }, 200, { status: 500, body: null }, 'HTTP 500'],
  ])('rejects when the device refuses the command (%s)', async (_name, reply, status, result, detail) => {
    const settings = { ...defaultLanSettings(), mode: 'lan' as const, token: 't' };
    const refused = `อุปกรณ์ไม่รับคำสั่งผ่าน LAN (${detail})`;

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...reply, result }), { status })));
    await expect(lanCommand(settings, 'dev1', 'switch', { switch: 'on' })).rejects.toThrow(refused);

    const sent: string[] = [];
    setLanAgentSocket({ readyState: 1, send: (data: string) => sent.push(data) } as unknown as WebSocket);
    const p = lanCommand(settings, 'dev1', 'switch', { switch: 'on' });
    dispatchLanAgentMessage(JSON.stringify({ ...reply, result, id: (JSON.parse(sent[0]!) as { id: string }).id }));
    await expect(p).rejects.toThrow(refused);
  });

  it('POSTs /v1/command and logs outbound payload', async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await lanCommand(
      { ...defaultLanSettings(), mode: 'lan', token: 't' },
      'dev1',
      'switch',
      { switch: 'on' },
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `http://${DEFAULT_LAN_HOST}:${DEFAULT_LAN_PORT}/v1/command`,
      expect.objectContaining({ method: 'POST' }),
    );
    const snap = getWsTrafficSnapshot();
    expect(snap).toHaveLength(1);
    expect(snap[0]?.direction).toBe('out');
    expect(JSON.parse(snap[0]!.raw)).toEqual({
      path: '/v1/command',
      deviceid: 'dev1',
      command: 'switch',
      data: { switch: 'on' },
    });
  });

  it('does not log traffic in auto/cloud mode', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"ok":true}', { status: 200 })),
    );

    await lanCommand(
      { ...defaultLanSettings(), mode: 'auto', token: 't' },
      'dev1',
      'switch',
      { switch: 'on' },
    );

    expect(getWsTrafficSnapshot()).toEqual([]);
  });

  it('logs error body inbound when agent returns non-OK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":"device_not_found"}', { status: 404 })),
    );

    await expect(
      lanCommand(
        { ...defaultLanSettings(), mode: 'lan', token: 't' },
        'dev1',
        'switch',
        { switch: 'off' },
      ),
    ).rejects.toThrow(/404/);

    const snap = getWsTrafficSnapshot();
    expect(snap.map((e) => e.direction)).toEqual(['out', 'in']);
    expect(snap[1]?.raw).toBe('{"error":"device_not_found"}');
  });
});

describe('LAN websocket helpers', () => {
  it('agentWsUrl encodes token on localhost', () => {
    expect(
      agentWsUrl({
        mode: 'lan',
        agentHost: DEFAULT_LAN_HOST,
        agentPort: DEFAULT_LAN_PORT,
        fallbackHost: '',
        token: 'ab/c+',
        manualKeys: {},
      }),
    ).toBe(`ws://127.0.0.1:${DEFAULT_LAN_PORT}/v1/ws?token=${encodeURIComponent('ab/c+')}`);
  });

  it('dispatchLanAgentMessage returns snapshots and ignores command acks', () => {
    expect(
      dispatchLanAgentMessage(
        '{"devices":[{"deviceid":"a","params":{},"updatedAt":1,"online":true}]}',
      ),
    ).toEqual([{ deviceid: 'a', params: {}, updatedAt: 1, online: true }]);
    expect(dispatchLanAgentMessage('{"id":"9","ok":true}')).toBeNull();
  });

  it('parseLanDevicesMessage reads devices array', () => {
    expect(parseLanDevicesMessage('{"devices":[{"deviceid":"a","params":{},"updatedAt":1,"online":true}]}')).toEqual([
      { deviceid: 'a', params: {}, updatedAt: 1, online: true },
    ]);
    expect(parseLanDevicesMessage('{')).toBeNull();
    expect(parseLanDevicesMessage('{"devices":null}')).toBeNull();
  });
});

describe('LAN settings + cache storage', () => {
  const originalChrome = globalThis.chrome;
  let memory: Record<string, unknown>;
  let originalLocal: typeof chrome.storage.local;

  beforeEach(() => {
    memory = {};
    originalLocal = chrome.storage.local;
    // In-memory chrome.storage.local mock for settings/cache
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (chrome.storage.local as any) = {
      get: vi.fn(async (keys?: unknown) => {
        if (!keys) return { ...memory };
        if (typeof keys === 'string') return { [keys]: memory[keys] };
        if (Array.isArray(keys)) {
          const out: Record<string, unknown> = {};
          for (const key of keys) out[key] = memory[key];
          return out;
        }
        if (typeof keys === 'object') {
          const template = keys as Record<string, unknown>;
          const out: Record<string, unknown> = {};
          for (const [key, fallback] of Object.entries(template)) {
            out[key] = key in memory ? memory[key] : fallback;
          }
          return out;
        }
        return { ...memory };
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        Object.assign(memory, items);
      }),
      remove: vi.fn(async (keys: string | string[]) => {
        const arr = Array.isArray(keys) ? keys : [keys];
        for (const key of arr) delete memory[key];
      }),
    };
  });

  afterEach(() => {
    chrome.storage.local = originalLocal;
    // Restore any other chrome structure that tests might rely on
    if (originalChrome) {
      Object.assign(globalThis, { chrome: originalChrome });
    }
  });

  it('defaultLanSettings returns expected defaults', () => {
    expect(defaultLanSettings()).toEqual({
      mode: 'auto',
      agentHost: DEFAULT_LAN_HOST,
      agentPort: DEFAULT_LAN_PORT,
      fallbackHost: '',
      token: '',
      manualKeys: {},
    });
  });

  it('getLanSettings ignores a stored public agentHost', async () => {
    memory[LAN_SETTINGS_KEY] = {
      mode: 'lan',
      agentHost: '8.8.8.8',
      agentPort: DEFAULT_LAN_PORT,
      token: 't',
      manualKeys: {},
    };
    const settings = await getLanSettings();
    expect(settings.agentHost).toBe(DEFAULT_LAN_HOST);
  });

  it('getLanSettings falls back to defaults when storage empty', async () => {
    const settings = await getLanSettings();
    expect(settings).toEqual(defaultLanSettings());
  });

  it('setLanSettings merges patch and persists to storage', async () => {
    const next = await setLanSettings({
      token: 'abc',
      manualKeys: { dev1: 'key1' },
    });

    expect(next.token).toBe('abc');
    expect(next.manualKeys).toEqual({ dev1: 'key1' });
    expect(next.mode).toBe('auto');
    expect(next.agentHost).toBe(DEFAULT_LAN_HOST);
    expect(next.agentPort).toBe(DEFAULT_LAN_PORT);

    const stored = memory[LAN_SETTINGS_KEY] as unknown;
    expect(stored).toEqual(next);

    const again = await getLanSettings();
    expect(again).toEqual(next);
  });

  it('device cache roundtrips through chrome.storage.local', async () => {
    const sample = [
      {
        deviceid: 'dev1',
        name: 'Device 1',
        brandName: 'Brand',
        productModel: 'Model',
        online: true,
        params: { foo: 'bar' },
      },
    ];

    await setDeviceCache(sample);
    const stored = memory[LAN_CACHE_KEY];
    expect(stored).toEqual(sample);

    const loaded = await getDeviceCache();
    expect(loaded).toEqual(sample);
  });
});

describe('thingFromItemData / cachedThingsToDevices', () => {
  const baseDevice: EwelinkDevice = {
    itemType: 1,
    itemData: {
      deviceid: 'dev12345',
      name: ' My Device ',
      online: true,
      ui: 'plug',
      brandName: 'Sonoff',
      productModel: 'POWCT',
      apikey: 'apikey-1',
      params: { watts: 100 },
      devicekey: 'device-key-1',
      extra: { uiid: 190 },
    },
  };

  it('thingFromItemData maps itemData into CachedThing', () => {
    const thing = thingFromItemData(baseDevice.itemData);

    expect(thing).toEqual({
      deviceid: 'dev12345',
      name: 'My Device',
      brandName: 'Sonoff',
      productModel: 'POWCT',
      online: true,
      apikey: 'apikey-1',
      devicekey: 'device-key-1',
      uiid: 190,
      params: { watts: 100 },
    });
  });

  it('cachedThingsToDevices maps back to EwelinkDevice itemType 1', () => {
    const thing = thingFromItemData(baseDevice.itemData);
    const [roundtrip] = cachedThingsToDevices([thing]);

    expect(roundtrip.itemType).toBe(1);
    expect(roundtrip.itemData).toMatchObject({
      deviceid: baseDevice.itemData.deviceid,
      name: 'My Device',
      online: true,
      brandName: baseDevice.itemData.brandName,
      productModel: baseDevice.itemData.productModel,
      apikey: baseDevice.itemData.apikey,
      params: baseDevice.itemData.params,
      devicekey: baseDevice.itemData.devicekey,
      extra: { uiid: 190 },
    });
  });
});

describe('mergeCachedThingsWithManualKeys', () => {
  const cached = {
    deviceid: 'dev1',
    name: 'POWCT',
    brandName: 'Sonoff',
    productModel: 'POWCT',
    online: true,
    devicekey: 'cloud-key',
    uiid: 190,
  };

  it('overrides cache devicekey and stubs unknown ids', () => {
    const merged = mergeCachedThingsWithManualKeys([cached], {
      dev1: 'manual-key',
      '  newdev  ': '  new-key  ',
      blank: '   ',
    });

    expect(merged).toEqual([
      { ...cached, devicekey: 'manual-key' },
      {
        deviceid: 'newdev',
        name: 'newdev',
        brandName: '',
        productModel: '',
        online: false,
        devicekey: 'new-key',
      },
    ]);
  });

  it('keysFromCachedThings skips empty keys and keeps uiid', () => {
    expect(
      keysFromCachedThings([
        cached,
        { deviceid: 'x', name: 'x', brandName: '', productModel: '', online: false },
      ]),
    ).toEqual([{ deviceid: 'dev1', devicekey: 'cloud-key', uiid: 190 }]);
  });
});

