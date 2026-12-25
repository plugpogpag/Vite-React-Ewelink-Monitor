import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ensureCurrentCycle } from '@/billing/catchup';
import {
  deleteBillingCycle,
  getBillingProfile,
  getReport,
  listCycles,
  listReports,
  setBillingProfile,
  upsertCycle,
} from '@/billing/store';
import { readStoredFtTable } from '@/billing/ensureFt';
import type { BillingCycle, BillingProfile } from '@/billing/types';
import { queryKeys } from './queryKeys';

export function useBillingProfileQuery() {
  return useQuery({
    queryKey: queryKeys.billingProfile(),
    queryFn: getBillingProfile,
    staleTime: 5_000,
  });
}

export function useFtTableQuery() {
  return useQuery({
    queryKey: queryKeys.ftTable(),
    queryFn: readStoredFtTable,
    staleTime: 5_000,
  });
}

export function useBillingProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profile: BillingProfile) => setBillingProfile(profile),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.billingProfile() });
    },
  });
}

export function useBillingCyclesQuery() {
  return useQuery({
    queryKey: queryKeys.billingCycles(),
    queryFn: listCycles,
    staleTime: 5_000,
  });
}

export function useBillingCycleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cycle: BillingCycle) => upsertCycle(cycle),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.billingCycles() });
    },
  });
}

export function useDeleteBillingCycleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (cycleId: string) => {
      await deleteBillingCycle(cycleId);
      await ensureCurrentCycle();
    },
    onSuccess: () => {
      invalidateBillingData(queryClient);
    },
  });
}

export function useBillingReportsQuery() {
  return useQuery({
    queryKey: queryKeys.billingReports(),
    queryFn: async () => {
      const reports = await listReports();
      const map: Record<string, Awaited<ReturnType<typeof listReports>>[number]> = {};
      for (const report of reports) map[report.cycleId] = report;
      return map;
    },
    staleTime: 5_000,
  });
}

export function useBillingReportQuery(cycleId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.billingReport(cycleId ?? ''),
    queryFn: () => {
      if (!cycleId) return null;
      return getReport(cycleId);
    },
    enabled: Boolean(cycleId),
    staleTime: 5_000,
  });
}

export function invalidateBillingData(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: queryKeys.billing() });
}
