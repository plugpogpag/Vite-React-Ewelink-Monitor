import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { queryClient } from '@/lib/queryClient';
import { useBillingStorageSync } from '@/hooks/useBillingStorageSync';

function QueryProviderInner({ children }: { children: ReactNode }) {
  useBillingStorageSync();
  return children;
}

export default function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <QueryProviderInner>{children}</QueryProviderInner>
    </QueryClientProvider>
  );
}
