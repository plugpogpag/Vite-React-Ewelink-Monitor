import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';

const PROFILE_KEY = 'billing_profile';
const CYCLES_KEY = 'billing_cycles';
const REPORTS_KEY = 'billing_reports';
const IMPORTS_KEY = 'billing_energy_imports';
const FT_TABLE_KEY = 'billing_ft_table';

/** Invalidate billing queries when chrome.storage.local changes from another context. */
export function useBillingStorageSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: 'sync' | 'local' | 'managed' | 'session',
    ) => {
      if (areaName !== 'local') return;

      if (PROFILE_KEY in changes) {
        queryClient.invalidateQueries({ queryKey: queryKeys.billingProfile() });
      }
      if (CYCLES_KEY in changes) {
        queryClient.invalidateQueries({ queryKey: queryKeys.billingCycles() });
      }
      if (REPORTS_KEY in changes) {
        queryClient.invalidateQueries({ queryKey: queryKeys.billingReports() });
      }
      if (IMPORTS_KEY in changes) {
        queryClient.invalidateQueries({ queryKey: queryKeys.energyImports() });
      }
      if (FT_TABLE_KEY in changes) {
        queryClient.invalidateQueries({ queryKey: queryKeys.ftTable() });
      }
    };

    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [queryClient]);
}
