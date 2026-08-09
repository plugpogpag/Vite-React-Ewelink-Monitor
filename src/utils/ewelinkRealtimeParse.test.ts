import { describe, expect, it } from 'vitest';
import {
  isAuthHandshakeReply,
  parseDevicePushMessage,
} from '@/utils/ewelinkRealtimeParse';

describe('parseDevicePushMessage', () => {
  it('parses switch update from device', () => {
    const push = parseDevicePushMessage({
      action: 'update',
      deviceid: 'abc123',
      params: { switch: 'on' },
      userAgent: 'device',
    });
    expect(push).toEqual({
      deviceId: 'abc123',
      params: { switch: 'on' },
      online: undefined,
    });
  });

  it('parses sysmsg online change', () => {
    const push = parseDevicePushMessage({
      action: 'sysmsg',
      deviceid: 'abc123',
      online: false,
    });
    expect(push).toEqual({
      deviceId: 'abc123',
      params: undefined,
      online: false,
    });
  });

  it('parses push without action but with params', () => {
    const push = parseDevicePushMessage({
      deviceid: 'abc123',
      params: { switches: [{ switch: 'off', outlet: 0 }] },
      sequence: '1',
    });
    expect(push?.deviceId).toBe('abc123');
    expect(push?.params).toEqual({ switches: [{ switch: 'off', outlet: 0 }] });
  });

  it('maps config to params', () => {
    const push = parseDevicePushMessage({
      action: 'update',
      deviceid: 'abc123',
      config: { switch: 'on' },
    });
    expect(push?.params).toEqual({ switch: 'on' });
  });

  it('maps itemData.params to params', () => {
    const push = parseDevicePushMessage({
      action: 'update',
      deviceid: 'abc123',
      itemData: { params: { switch: 'off' } },
    });
    expect(push?.params).toEqual({ switch: 'off' });
  });

  it('reads top-level d_seq for measurement dedupe', () => {
    const push = parseDevicePushMessage({
      action: 'update',
      deviceid: 'pow1',
      userAgent: 'device',
      d_seq: 1574303644676,
      params: { power: 3516, voltage: 22000 },
    });
    expect(push).toEqual({
      deviceId: 'pow1',
      params: { power: 3516, voltage: 22000 },
      online: undefined,
      dSeq: 1574303644676,
    });
  });
});

describe('isAuthHandshakeReply', () => {
  it('detects userOnline success', () => {
    expect(isAuthHandshakeReply({ error: 0, apikey: 'user-key' })).toBe(true);
  });

  it('ignores device updates', () => {
    expect(isAuthHandshakeReply({ action: 'update', deviceid: 'x' })).toBe(false);
  });
});
