import {
  catchupPendingCycles,
  cycleIdFromAlarm,
  isBillingAlarm,
  isFtRefreshAlarm,
  runScheduledFtRefresh,
  scheduleCycleAlarms,
} from '@/billing/catchup';
import { listCycles } from '@/billing/store';
import { markCycleFailed, runBillingForCycle } from '@/billing/runBilling';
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

chrome.alarms?.onAlarm.addListener((alarm) => {
  if (isFtRefreshAlarm(alarm.name)) {
    void runScheduledFtRefresh().catch((err) => console.warn('[billing] Ft alarm', err));
    return;
  }
  if (!isBillingAlarm(alarm.name)) return;
  const cycleId = cycleIdFromAlarm(alarm.name);
  void (async () => {
    const cycles = await listCycles();
    const cycle = cycles.find((c) => c.id === cycleId);
    if (!cycle || cycle.status === 'completed') return;
    try {
      await runBillingForCycle(cycle);
      await scheduleCycleAlarms();
    } catch (err) {
      await markCycleFailed(cycle, err instanceof Error ? err.message : String(err));
    }
  })();
});
