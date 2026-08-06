import type { TariffId } from './types';
import { VAT_RATE, Decimal, d, roundBaht } from './money';

export type EnergyLine = {
  label: string;
  kWh: number;
  rateBahtPerKwh: number;
  amountBaht: number;
};

export type BillBreakdown = {
  tariffId: TariffId;
  kWh: number;
  ftBahtPerKwh: number;
  energyLines: EnergyLine[];
  energySubtotal: number;
  serviceCharge: number;
  demandCharge: number;
  baseTotal: number;
  ftCharge: number;
  vat: number;
  grandTotal: number;
};

type Block = { upToExclusive: number; rate: number; label: string };

type Schedule = {
  blocks: Block[];
  serviceCharge: number;
  /** Baht per kW — when set, demandKw from input is required for a full bill */
  demandBahtPerKw?: number;
};

/** MEA non-TOU schedules (structure May 2023+). Update when กฟน. changes base rates. */
const SCHEDULES: Record<TariffId, Schedule> = {
  '1.1': {
    serviceCharge: 8.19,
    blocks: [
      { upToExclusive: 15, rate: 2.3488, label: '15 หน่วยแรก (1–15)' },
      { upToExclusive: 25, rate: 2.9882, label: '10 หน่วยต่อไป (16–25)' },
      { upToExclusive: 35, rate: 3.2405, label: '10 หน่วยต่อไป (26–35)' },
      { upToExclusive: 100, rate: 3.6237, label: '65 หน่วยต่อไป (36–100)' },
      { upToExclusive: 150, rate: 3.7171, label: '50 หน่วยต่อไป (101–150)' },
      { upToExclusive: 400, rate: 4.2218, label: '250 หน่วยต่อไป (151–400)' },
      { upToExclusive: Number.POSITIVE_INFINITY, rate: 4.4217, label: 'เกินกว่า 400 หน่วย (401+)' },
    ],
  },
  '1.2': {
    serviceCharge: 24.62,
    blocks: [
      { upToExclusive: 150, rate: 3.2484, label: '150 หน่วยแรก (1–150)' },
      { upToExclusive: 400, rate: 4.2218, label: '250 หน่วยต่อไป (151–400)' },
      { upToExclusive: Number.POSITIVE_INFINITY, rate: 4.4217, label: 'เกินกว่า 400 หน่วย (401+)' },
    ],
  },
  '2.1.1': {
    serviceCharge: 312.24,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.9086, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '2.1.2': {
    serviceCharge: 33.29,
    blocks: [
      { upToExclusive: 150, rate: 3.2484, label: '150 หน่วยแรก (1–150)' },
      { upToExclusive: 400, rate: 4.2218, label: '250 หน่วยต่อไป (151–400)' },
      { upToExclusive: Number.POSITIVE_INFINITY, rate: 4.4217, label: 'เกินกว่า 400 หน่วย (401+)' },
    ],
  },
  '3.1.1': {
    serviceCharge: 312.24,
    demandBahtPerKw: 175.7,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.1097, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '3.1.2': {
    serviceCharge: 312.24,
    demandBahtPerKw: 196.26,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.1471, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '3.1.3': {
    serviceCharge: 312.24,
    demandBahtPerKw: 221.5,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.1751, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '5.1.1': {
    serviceCharge: 312.24,
    demandBahtPerKw: 220.56,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.1097, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '5.1.2': {
    serviceCharge: 312.24,
    demandBahtPerKw: 256.07,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.1471, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '5.1.3': {
    serviceCharge: 312.24,
    demandBahtPerKw: 276.64,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.1751, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '6.1.1': {
    serviceCharge: 312.24,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.4149, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '6.1.2': {
    serviceCharge: 312.24,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 3.5849, label: 'ค่าพลังงาน (ทุกหน่วย)' }],
  },
  '6.1.3': {
    serviceCharge: 20,
    blocks: [
      { upToExclusive: 10, rate: 2.8013, label: '10 หน่วยแรก (1–10)' },
      { upToExclusive: Number.POSITIVE_INFINITY, rate: 3.8919, label: 'เกินกว่า 10 หน่วย (11+)' },
    ],
  },
  '7.1': {
    serviceCharge: 115.16,
    blocks: [
      { upToExclusive: 100, rate: 2.0889, label: '100 หน่วยแรก (1–100)' },
      { upToExclusive: Number.POSITIVE_INFINITY, rate: 3.2405, label: 'เกินกว่า 100 หน่วย (101+)' },
    ],
  },
  '8': {
    serviceCharge: 0,
    blocks: [{ upToExclusive: Number.POSITIVE_INFINITY, rate: 6.8025, label: 'ค่าพลังงานชั่วคราว (ทุกหน่วย)' }],
  },
};

export { roundBaht } from './money';

function allocateBlocks(kWh: number, blocks: Block[]): EnergyLine[] {
  const lines: EnergyLine[] = [];
  let prev = 0;
  let remaining = d(Math.max(0, kWh));

  for (const block of blocks) {
    if (remaining.lte(0)) break;
    const capacity = d(block.upToExclusive - prev);
    const take = Decimal.min(remaining, capacity);
    if (take.gt(0)) {
      lines.push({
        label: block.label,
        kWh: take.toNumber(),
        rateBahtPerKwh: block.rate,
        amountBaht: roundBaht(take.times(block.rate)),
      });
      remaining = remaining.minus(take);
    }
    prev = block.upToExclusive;
  }

  return lines;
}

export function getDemandRate(tariffId: TariffId): number | undefined {
  return SCHEDULES[tariffId].demandBahtPerKw;
}

export function calculateBill(input: {
  tariffId: TariffId;
  kWh: number;
  ftBahtPerKwh: number;
  demandKw?: number;
  /** Override schedule demand rate (rare); default from schedule */
  demandBahtPerKw?: number;
}): BillBreakdown {
  const schedule = SCHEDULES[input.tariffId];
  const energyLines = allocateBlocks(input.kWh, schedule.blocks);
  const energySubtotal = roundBaht(
    energyLines.reduce((sum, line) => d(sum).plus(line.amountBaht), d(0)),
  );
  const serviceCharge = schedule.serviceCharge;
  const demandRate = input.demandBahtPerKw ?? schedule.demandBahtPerKw;
  const demandCharge =
    demandRate != null && input.demandKw != null && input.demandKw > 0
      ? roundBaht(d(input.demandKw).times(demandRate))
      : 0;
  const baseTotal = roundBaht(d(energySubtotal).plus(serviceCharge).plus(demandCharge));
  const ftCharge = roundBaht(d(Math.max(0, input.kWh)).times(input.ftBahtPerKwh));
  const vat = roundBaht(d(baseTotal).plus(ftCharge).times(VAT_RATE));
  const grandTotal = roundBaht(d(baseTotal).plus(ftCharge).plus(vat));

  return {
    tariffId: input.tariffId,
    kWh: input.kWh,
    ftBahtPerKwh: input.ftBahtPerKwh,
    energyLines,
    energySubtotal,
    serviceCharge,
    demandCharge,
    baseTotal,
    ftCharge,
    vat,
    grandTotal,
  };
}
