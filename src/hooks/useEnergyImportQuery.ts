import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteEnergyImport,
  listEnergyImports,
  saveEnergyImport,
  type EnergyImport,
} from '@/billing/energyImportStore';
import { queryKeys } from './queryKeys';
import { invalidateBillingData } from './useBillingQuery';

export function useEnergyImportsQuery() {
  return useQuery({
    queryKey: queryKeys.energyImports(),
    queryFn: listEnergyImports,
    staleTime: 5_000,
  });
}

export function useSaveEnergyImportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (record: EnergyImport) => saveEnergyImport(record),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energyImports() });
      invalidateBillingData(queryClient);
    },
  });
}

export function useDeleteEnergyImportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteEnergyImport(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energyImports() });
      invalidateBillingData(queryClient);
    },
  });
}
