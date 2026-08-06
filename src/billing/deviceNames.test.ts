import { describe, expect, it } from 'vitest';
import { enrichPerDeviceNames } from './deviceNames';

describe('enrichPerDeviceNames', () => {
  it('fills names from lookup map', () => {
    const out = enrichPerDeviceNames(
      [{ deviceId: 'abc123', kWh: 10 }],
      { abc123: 'มิเตอร์หลังบ้าน' },
    );
    expect(out[0]!.name).toBe('มิเตอร์หลังบ้าน');
  });

  it('keeps stored name when lookup missing', () => {
    const out = enrichPerDeviceNames(
      [{ deviceId: 'abc123', name: 'เก็บไว้แล้ว', kWh: 10 }],
      {},
    );
    expect(out[0]!.name).toBe('เก็บไว้แล้ว');
  });
});
