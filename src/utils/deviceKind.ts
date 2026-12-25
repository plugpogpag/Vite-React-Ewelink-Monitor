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

export function readSwitchOn(params: Record<string, unknown>): boolean | null {
  // Prefer multi-outlet shape when both keys exist (stale singular `switch` is common).
  const switches = params.switches;
  if (Array.isArray(switches) && switches.length > 0) {
    const first = switches[0];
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

export function buildSwitchParams(
  currentParams: Record<string, unknown>,
  on: boolean,
): Record<string, unknown> {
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
): Record<string, unknown> {
  const patch = buildSwitchParams(currentParams, on);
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
