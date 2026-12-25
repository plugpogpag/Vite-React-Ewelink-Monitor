import { useState } from 'react';
import { Alert, Button } from 'antd';
import { findImportGaps } from '@/billing/importReminder';
import { useBillingCyclesQuery, useBillingProfileQuery } from '@/hooks/useBillingQuery';
import { useEnergyImportsQuery } from '@/hooks/useEnergyImportQuery';
import { openOptionsTab } from '@/pages/options/optionsTabs';
import type { EwelinkDevice } from '@/utils/api';
import { formatBangkokDateTime } from '@/utils/dateFormat';

/** เตือนให้นำเข้าไฟล์ของปลั๊กที่ไม่มีประวัติบนคลาวด์ก่อนจบรอบบิล */
export default function ImportReminder({ devices }: { devices: EwelinkDevice[] }) {
  const { data: profile } = useBillingProfileQuery();
  const { data: cycles = [] } = useBillingCyclesQuery();
  const { data: imports } = useEnergyImportsQuery();
  const [now] = useState(() => Date.now());

  if (!profile || !imports) return null;

  // รอบเก่าก่อน — รอบที่จบแล้วอาจยังรอไฟล์อยู่
  const found = [...cycles]
    .sort((a, b) => a.endAt - b.endAt)
    .map((cycle) => ({
      cycle,
      gaps: findImportGaps(profile.deviceIds, devices, imports, cycle, now),
    }))
    .find((f) => f.gaps.length > 0);
  if (!found) return null;
  const { cycle, gaps } = found;

  return (
    <Alert
      type="warning"
      showIcon
      style={{ fontSize: 12 }}
      message={`รอบบิลรอไฟล์ของปลั๊ก — export หลัง ${formatBangkokDateTime(cycle.endAt)} แล้วนำเข้า รอบจะปิดเอง`}
      description={
        <>
          {gaps.map((gap) => (
            <div key={gap.name}>
              {gap.name}:{' '}
              {gap.coveredTo == null
                ? 'ยังไม่มีไฟล์'
                : `ไฟล์มีถึง ${formatBangkokDateTime(gap.coveredTo)}`}
            </div>
          ))}
          <Button size="small" style={{ marginTop: 8 }} onClick={() => openOptionsTab('energy')}>
            ไปหน้านำเข้าไฟล์
          </Button>
        </>
      }
    />
  );
}
