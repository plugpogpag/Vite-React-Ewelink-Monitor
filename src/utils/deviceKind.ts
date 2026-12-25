import { isEnergyMeterDevice } from '@/pages/billing/DeviceSelector';

export type DeviceKind = 'meter' | 'switch' | 'other';

export function classifyDevice(device: {
  productModel?: string;
  params?: Record<string, unknown>;
}): DeviceKind {
  if (isEnergyMeterDevice(device)) return 'meter';
  const params = device.params ?? {};
  if ('switch' in params || 'switches' in params) return 'switch';
  return 'other';
}

/** จำนวนช่องจริงตาม uiid — cloud เติม switches ให้ครบ 4 เสมอ จึงนับจาก array ไม่ได้ */
const CHANNELS_BY_UIID: Record<number, number> = {
  2: 2, 7: 2, 29: 2, 82: 2, 161: 2, 210: 2,
  3: 3, 8: 3, 30: 3, 83: 3, 162: 3, 211: 3,
  4: 4, 9: 4, 31: 4, 84: 4, 212: 4,
};

/** ช่องที่สั่งแยกกันได้ — ว่าง = ใช้ปุ่มเดียวสั่งทั้งตัว (ช่องเดียว หรือรุ่นที่ไม่รู้จัก) */
export function separateOutlets(uiid: number | undefined, params: Record<string, unknown>): number[] {
  const switches = Array.isArray(params.switches) ? (params.switches as Array<{ outlet?: number }>) : [];
  // เพิ่ม devicekey เองจะไม่มี uiid แต่ LAN รายงานเฉพาะช่องที่มีจริง
  const count = uiid === undefined ? (switches.length < 4 ? switches.length : 0) : (CHANNELS_BY_UIID[uiid] ?? 0);
  if (count < 2) return [];
  return switches.map((s, i) => s.outlet ?? i).filter((outlet) => outlet < count);
}

/** ไม่ระบุ outlet = ช่องแรก */
export function readSwitchOn(params: Record<string, unknown>, outlet?: number): boolean | null {
  // Prefer multi-outlet shape when both keys exist (stale singular `switch` is common).
  const switches = params.switches;
  if (Array.isArray(switches) && switches.length > 0) {
    const first: unknown =
      outlet === undefined
        ? switches[0]
        : switches.find((s: { outlet?: number }, i) => (s?.outlet ?? i) === outlet);
    if (outlet !== undefined && !first) return null;
    if (first && typeof first === 'object' && 'switch' in first) {
      const value = (first as { switch: unknown }).switch;
      if (typeof value === 'string') return value === 'on';
      if (typeof value === 'number') return value > 0;
      if (typeof value === 'boolean') return value;
    }
  }
  const sw = params.switch;
  if (typeof sw === 'string') return sw === 'on';
  if (typeof sw === 'number') return sw > 0;
  if (typeof sw === 'boolean') return sw;
  return null;
}

function hasSwitchOutlets(params: Record<string, unknown> | undefined): boolean {
  return Array.isArray(params?.switches) && (params!.switches as unknown[]).length > 0;
}

function withoutSingularSwitch(
  params: Record<string, unknown>,
): Record<string, unknown> {
  if (!('switch' in params)) return params;
  const { switch: _drop, ...rest } = params;
  return rest;
}

/**
 * Pick the richest switch shape for control commands.
 * Live cache can degrade to singular `{ switch }` after a bad merge; keep
 * the multi-outlet `switches` template from itemData / prior params.
 */
export function resolveSwitchControlParams(
  live: Record<string, unknown> | undefined,
  template: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const liveParams = live ?? {};
  const templateParams = template ?? {};
  if (hasSwitchOutlets(liveParams)) {
    return withoutSingularSwitch(liveParams);
  }
  if (hasSwitchOutlets(templateParams)) {
    return {
      ...withoutSingularSwitch(liveParams),
      switches: templateParams.switches,
    };
  }
  if (Object.keys(liveParams).length > 0) return liveParams;
  return templateParams;
}

/** ไม่ระบุ outlet = ทุกช่อง */
export function buildSwitchParams(
  currentParams: Record<string, unknown>,
  on: boolean,
  outlet?: number,
): Record<string, unknown> {
  if (outlet !== undefined) return { switches: [{ outlet, switch: on ? 'on' : 'off' }] };
  if (Array.isArray(currentParams.switches)) {
    return {
      switches: (currentParams.switches as Array<{ outlet?: number; switch: string }>).map(
        (s, i) => ({
          outlet: s.outlet ?? i,
          switch: on ? 'on' : 'off',
        }),
      ),
    };
  }
  return { switch: on ? 'on' : 'off' };
}

/** Merge switch patch into full device params (for cache updates after toggle). */
export function mergeSwitchParams(
  currentParams: Record<string, unknown>,
  on: boolean,
  outlet?: number,
): Record<string, unknown> {
  const patch = buildSwitchParams(currentParams, on, outlet);
  if (outlet !== undefined) return mergeParamsFromPush(currentParams, patch);
  if (Array.isArray(patch.switches)) {
    return {
      ...withoutSingularSwitch(currentParams),
      switches: patch.switches,
    };
  }
  return { ...currentParams, ...patch };
}

/** Merge WebSocket / REST param patches into cached device params. */
export function mergeParamsFromPush(
  currentParams: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const switchOn = readSwitchOn(patch);
  if (switchOn !== null && !Array.isArray(patch.switches)) {
    const { switch: _ignored, ...rest } = patch;
    return { ...mergeSwitchParams(currentParams, switchOn), ...rest };
  }

  if (Array.isArray(patch.switches)) {
    const current = Array.isArray(currentParams.switches)
      ? (currentParams.switches as Array<{ outlet?: number; switch: string }>)
      : [];
    const merged = [...current];
    for (const incoming of patch.switches as Array<{ outlet?: number; switch: string }>) {
      const outlet = incoming.outlet ?? 0;
      const idx = merged.findIndex((s) => (s.outlet ?? 0) === outlet);
      if (idx >= 0) merged[idx] = { ...merged[idx]!, ...incoming };
      else merged.push(incoming);
    }
    return { ...withoutSingularSwitch({ ...currentParams, ...patch }), switches: merged };
  }

  return { ...currentParams, ...patch };
}
