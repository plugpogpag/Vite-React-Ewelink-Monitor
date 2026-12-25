export type DeviceStatusPush = {
  deviceId: string;
  params?: Record<string, unknown>;
  online?: boolean;
  /** Top-level WS `d_seq` — device report sequence for deduping measurement pushes. */
  dSeq?: number | string;
};

function readDeviceSeq(msg: Record<string, unknown>): number | string | undefined {
  const raw = msg.d_seq;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') return raw;
  return undefined;
}

/** Parse eWeLink cloud WebSocket push into a device status patch. */
export function parseDevicePushMessage(
  msg: Record<string, unknown>,
): DeviceStatusPush | null {
  const deviceId =
    typeof msg.deviceid === 'string'
      ? msg.deviceid
      : typeof msg.deviceId === 'string'
        ? msg.deviceId
        : null;
  if (!deviceId) return null;

  const action = typeof msg.action === 'string' ? msg.action : undefined;
  const online = typeof msg.online === 'boolean' ? msg.online : undefined;
  const dSeq = readDeviceSeq(msg);

  let params: Record<string, unknown> | undefined;
  if (msg.params && typeof msg.params === 'object') {
    params = msg.params as Record<string, unknown>;
  } else if (msg.config && typeof msg.config === 'object') {
    params = msg.config as Record<string, unknown>;
  } else if (msg.itemData && typeof msg.itemData === 'object') {
    const itemData = msg.itemData as Record<string, unknown>;
    if (itemData.params && typeof itemData.params === 'object') {
      params = itemData.params as Record<string, unknown>;
    }
  }

  if (action === 'update' || action === 'sysmsg' || params || online !== undefined) {
    return {
      deviceId,
      params,
      online,
      ...(dSeq !== undefined ? { dSeq } : {}),
    };
  }

  return null;
}

export function isAuthHandshakeReply(msg: Record<string, unknown>): boolean {
  if (msg.action === 'update' || msg.action === 'sysmsg') return false;
  return msg.config !== undefined || msg.error === 0 || typeof msg.apikey === 'string';
}

/** ข้อความนี้ตอบคำสั่งนี้หรือไม่ — อุปกรณ์เดียวอาจมีหลายคำสั่งค้างพร้อมกัน (แยกช่อง) */
export function isReplyToCommand(
  msg: Record<string, unknown>,
  command: { sequence: string; deviceId: string; params: Record<string, unknown> },
  sentSequences: ReadonlySet<string>,
): boolean {
  if (msg.sequence === command.sequence) return true;
  if (msg.deviceid !== command.deviceId || sentSequences.has(String(msg.sequence))) return false;
  if (typeof msg.error === 'number' && msg.error !== 0) return true;
  if (!Array.isArray(command.params.switches)) return true;
  // อุปกรณ์รายงานเอง นับเฉพาะเมื่อทุกช่องที่สั่งเปลี่ยนตามแล้ว
  type Outlet = { outlet?: number; switch?: unknown };
  const reported = (msg.params as { switches?: unknown } | undefined)?.switches;
  return (
    Array.isArray(reported) &&
    (command.params.switches as Outlet[]).every((want) =>
      (reported as Outlet[]).some((now) => now.outlet === want.outlet && now.switch === want.switch),
    )
  );
}
