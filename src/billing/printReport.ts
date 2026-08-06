export type PrintableReport = {
  cycleLabel: string;
  tariffId: string;
  ftMonthKey: string;
  ftBahtPerKwh: number;
  ftSource: string;
  totalKWh: number;
  perDevice: { deviceId: string; name?: string; kWh: number; amountBaht?: number }[];
  energyLines: { label: string; kWh: number; rateBahtPerKwh: number; amountBaht: number }[];
  serviceCharge: number;
  demandCharge: number;
  baseTotal: number;
  ftCharge: number;
  vat: number;
  grandTotal: number;
  disclaimer: string;
};

const STORAGE_KEY = 'billing_print_payload';

export async function openPrintReport(report: PrintableReport): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: report });
  const url = chrome.runtime.getURL('src/pages/billing/print.html');
  // Options page is a full tab — no `tabs` permission needed
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function loadPrintPayload(): Promise<PrintableReport | null> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return (result[STORAGE_KEY] as PrintableReport | undefined) ?? null;
}
