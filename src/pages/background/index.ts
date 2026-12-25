import {
  billEndedCycles,
  catchupPendingCycles,
  isBillingAlarm,
  isFtRefreshAlarm,
  runScheduledFtRefresh,
} from '@/billing/catchup';
import { IMPORTS_KEY } from '@/billing/energyImportStore';
import { startLogin } from '@/utils/api';
import {
  isStartLoginRequest,
  type StartLoginResponse,
} from '@/utils/messages';

console.log('[eWeLink Monitor] background service worker ready');

void catchupPendingCycles().catch((err) => {
  console.error('[billing] catchup failed', err);
});

/**
 * OAuth must run in the service worker. Calling launchWebAuthFlow from the
 * popup closes the popup (focus loss) and aborts setTokens on macOS.
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!isStartLoginRequest(message)) return;

  void (async () => {
    try {
      await startLogin();
      const res: StartLoginResponse = { ok: true };
      sendResponse(res);
    } catch (err) {
      const res: StartLoginResponse = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      sendResponse(res);
    }
  })();

  return true;
});

// ล้างของเก่าจากระบบเก็บยอดรายวัน (เลิกใช้แล้ว — ใช้ไฟล์ XLSX แทน)
void chrome.alarms?.clear('energy-daily-snapshot');
void chrome.storage.local.remove('energy_daily_kwh_snapshots');

chrome.alarms?.onAlarm.addListener((alarm) => {
  if (isFtRefreshAlarm(alarm.name)) {
    void runScheduledFtRefresh().catch((err) => console.warn('[billing] Ft alarm', err));
    return;
  }
  if (!isBillingAlarm(alarm.name)) return;
  void billEndedCycles().catch((err) => console.error('[billing] cycle alarm failed', err));
});

// ไฟล์ใหม่อาจทำให้รอบที่รออยู่ปิดได้
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !(IMPORTS_KEY in changes)) return;
  void billEndedCycles().catch((err) => console.error('[billing] close after import failed', err));
});
