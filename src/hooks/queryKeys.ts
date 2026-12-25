export const queryKeys = {
  all: ['ewelink'] as const,
  auth: () => [...queryKeys.all, 'auth'] as const,
  families: () => [...queryKeys.all, 'families'] as const,
  devices: (familyId: string) => [...queryKeys.all, 'devices', familyId] as const,
  deviceStatuses: (deviceIds: string[]) =>
    [...queryKeys.all, 'deviceStatuses', ...deviceIds] as const,
  billing: () => [...queryKeys.all, 'billing'] as const,
  billingProfile: () => [...queryKeys.billing(), 'profile'] as const,
  billingCycles: () => [...queryKeys.billing(), 'cycles'] as const,
  billingReports: () => [...queryKeys.billing(), 'reports'] as const,
  billingReport: (cycleId: string) => [...queryKeys.billing(), 'report', cycleId] as const,
  ftTable: () => [...queryKeys.billing(), 'ftTable'] as const,
  energyImports: () => [...queryKeys.billing(), 'energyImports'] as const,
  hoursKwh: (deviceId: string, rangeStartMs: number, asOfHourMs: number) =>
    [...queryKeys.billing(), 'hoursKwh', deviceId, rangeStartMs, asOfHourMs] as const,
};
