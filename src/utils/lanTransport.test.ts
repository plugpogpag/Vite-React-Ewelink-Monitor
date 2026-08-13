import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import {
  DEFAULT_LAN_PORT,
  LAN_CACHE_KEY,
  LAN_FRESH_MS,
  LAN_SETTINGS_KEY,
  agentWsUrl,
  cachedThingsToDevices,
  defaultLanSettings,
  getDeviceCache,
  getLanSettings,
  keysFromCachedThings,
  mergeCachedThingsWithManualKeys,
  parseLanDevicesMessage,
  pickDeviceSource,
  setDeviceCache,
  setLanSettings,
  thingFromItemData,
} from '@/utils/lanTransport';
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

describe('LAN websocket helpers', () => {
  it('agentWsUrl encodes token on localhost', () => {
    expect(
      agentWsUrl({
        mode: 'lan',
        agentPort: DEFAULT_LAN_PORT,
        token: 'ab/c+',
        manualKeys: {},
      }),
    ).toBe(`ws://127.0.0.1:${DEFAULT_LAN_PORT}/v1/ws?token=${encodeURIComponent('ab/c+')}`);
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
      agentPort: DEFAULT_LAN_PORT,
      token: '',
      manualKeys: {},
    });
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

