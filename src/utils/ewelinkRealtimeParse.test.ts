import { describe, expect, it } from 'vitest';
import { isReplyToCommand,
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

describe('isReplyToCommand', () => {
  const command = { sequence: '2', deviceId: 'd1', params: { switches: [{ outlet: 1, switch: 'on' }] } };
  const sent = new Set(['1', '2']);
  const report = (first: string, second: string) => ({
    deviceid: 'd1',
    params: { switches: [{ outlet: 0, switch: first }, { outlet: 1, switch: second }] },
  });

  it.each([
    ['its own ack', { sequence: '2', deviceid: 'd1', error: 0 }, true],
    ['the ack of the other gang', { sequence: '1', deviceid: 'd1', error: 0 }, false],
    ['the refusal of the other gang', { sequence: '1', deviceid: 'd1', error: 504 }, false],
    ['a refusal without a sequence', { deviceid: 'd1', error: 504 }, true],
    ['a report before this gang changed', report('on', 'off'), false],
    ['a report after this gang changed', report('on', 'on'), true],
    ['a power reading', { deviceid: 'd1', params: { power: 5 } }, false],
    ['another device', { ...report('on', 'on'), deviceid: 'd2' }, false],
  ])('%s', (_name, msg, expected) => {
    expect(isReplyToCommand(msg, command, sent)).toBe(expected);
  });
});
