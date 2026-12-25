import { useMemo, useState } from 'react';
import { Alert, Card, Space, Typography, message } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { buildDefaultCycle, editableCycle, withCycleClockTimes } from '@/billing/cycle';
import { formatBaht, formatFtRate, formatKwh } from '@/billing/moneyFormat';
import { ensureFtForMonth } from '@/billing/ensureFt';
import { runBillingForCycle } from '@/billing/runBilling';
import { defaultBillingProfile, listCycles, upsertCycle } from '@/billing/store';
import type { BillingCycle, BillingProfile } from '@/billing/types';
import { DEFAULT_CYCLE_TEMPLATE, tariffNeedsDemand } from '@/billing/types';
import { useAuthStatusQuery, useFamiliesQuery } from '@/hooks/useAuthQuery';
import { useDevicesQuery } from '@/hooks/useDevicesQuery';
import {
  invalidateBillingData,
  useBillingCyclesQuery,
  useBillingProfileMutation,
  useBillingProfileQuery,
  useFtTableQuery,
} from '@/hooks/useBillingQuery';
import { formatMonthKeyBE } from '@/utils/dateFormat';
import BillingActions from './BillingActions';
import CycleTemplateForm from './CycleTemplateForm';
import DemandInput from './DemandInput';
import DeviceSelector, { isEnergyMeterDevice } from './DeviceSelector';
import FtSettingsPanel from './FtSettingsPanel';
import ImportReminder from './ImportReminder';
import TariffSelector from './TariffSelector';
import { forecastLabel, incompleteNote, preliminaryLabel } from './billingSummaryUtils';
import { billingFtMonthKey, computeFtLabel } from './billingSettingsUtils';

const { Text } = Typography;

const EMPTY_FT_TABLE = {};

function defaultPendingCycle(profile: BillingProfile): BillingCycle {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return buildDefaultCycle(
    { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 },
    profile.template,
  );
}

function withClockTemplate(profile: BillingProfile): BillingProfile {
  return {
    ...profile,
    template: {
      ...DEFAULT_CYCLE_TEMPLATE,
      dayOfMonth: profile.template.dayOfMonth,
    },
  };
}

/** Persist the edited pending cycle (exact start/end), replacing a shifted pending id if needed. */
async function syncPendingCycle(draft: BillingCycle) {
  const cycles = await listCycles();
  // หน้านี้อาจยังถือรอบที่เพิ่งถูกปิดเบื้องหลัง
  if (cycles.some((c) => c.id === draft.id && c.status === 'completed')) {
    throw new Error('รอบนี้ปิดไปแล้ว — โหลดหน้านี้ใหม่แล้วลองอีกครั้ง');
  }
  const pending = cycles.find((c) => c.status === 'pending');
  const next = { ...draft, status: 'pending' as const };

  if (pending && pending.id !== next.id) {
    const remaining = cycles.filter((c) => c.id !== pending.id);
    await chrome.storage.local.set({ billing_cycles: remaining });
  }
  await upsertCycle(next);
  return next;
}

export default function BillingSettings() {
  const queryClient = useQueryClient();
  const { data: storedProfile, isLoading: profileLoading } = useBillingProfileQuery();
  const { data: cycles = [] } = useBillingCyclesQuery();
  const { data: ftTable = EMPTY_FT_TABLE, isLoading: ftTableLoading } = useFtTableQuery();
  const profileMutation = useBillingProfileMutation();
  const { data: auth } = useAuthStatusQuery();
  const { data: families = [] } = useFamiliesQuery(auth?.authenticated ?? false);
  const familyId = families[0]?.id;
  const { data: deviceList = [] } = useDevicesQuery(familyId);

  const storedPendingCycle = useMemo(() => editableCycle(cycles), [cycles]);

  const [profile, setProfile] = useState<BillingProfile>(defaultBillingProfile());
  const [draftCycle, setDraftCycle] = useState<BillingCycle | null>(null);
  const [ftLoading, setFtLoading] = useState(false);
  const [calcLoading, setCalcLoading] = useState(false);
  const [syncedProfile, setSyncedProfile] = useState(storedProfile);
  const [syncedPendingCycle, setSyncedPendingCycle] = useState(storedPendingCycle);
  const [syncedProfileForCycle, setSyncedProfileForCycle] = useState(storedProfile);

  const pendingCycle = useMemo(() => {
    const raw = draftCycle ?? storedPendingCycle;
    return raw ? withCycleClockTimes(raw) : null;
  }, [draftCycle, storedPendingCycle]);

  const devices = useMemo(
    () =>
      deviceList.map((d) => ({
        id: d.itemData.deviceid,
        name: d.itemData.name || d.itemData.deviceid,
        model: d.itemData.productModel,
        isMeter: isEnergyMeterDevice(d.itemData),
      })),
    [deviceList],
  );

  if (storedProfile !== syncedProfile) {
    setSyncedProfile(storedProfile);
    if (storedProfile) setProfile(storedProfile);
  }

  if (
    storedPendingCycle !== syncedPendingCycle ||
    storedProfile !== syncedProfileForCycle
  ) {
    setSyncedPendingCycle(storedPendingCycle);
    setSyncedProfileForCycle(storedProfile);
    if (storedPendingCycle) {
      setDraftCycle(storedPendingCycle);
    } else if (storedProfile) {
      setDraftCycle(defaultPendingCycle(storedProfile));
    }
  }

  const ftLabel = useMemo(
    () => computeFtLabel(profile, pendingCycle, ftTable),
    [profile, pendingCycle, ftTable],
  );

  const onRefreshFt = async () => {
    setFtLoading(true);
    try {
      const monthKey = billingFtMonthKey(profile, pendingCycle);
      const ft = await ensureFtForMonth(monthKey, profile.tariffId, {
        ...profile,
        ftManualBahtPerKwh: undefined,
      });
      setProfile({ ...profile, ftMonthKey: monthKey, ftManualBahtPerKwh: undefined });
      message.success(
        `ดึง Ft เดือน ${formatMonthKeyBE(ft.monthKey)} สำเร็จ (${formatFtRate(ft.bahtPerKwh)})`,
      );
    } catch (err) {
      message.warning(err instanceof Error ? err.message : 'ดึง Ft ไม่สำเร็จ — ใช้ค่ามือ');
    } finally {
      setFtLoading(false);
    }
  };

  const onRunBilling = async () => {
    setCalcLoading(true);
    try {
      const nonMeters = profile.deviceIds.filter(
        (id) => !devices.find((d) => d.id === id)?.isMeter,
      );
      if (nonMeters.length > 0) {
        const names = nonMeters
          .map((id) => devices.find((d) => d.id === id)?.name ?? id)
          .join(', ');
        throw new Error(`เอาออกจากบิลก่อน (ไม่มีมิเตอร์): ${names}`);
      }

      const cycle =
        pendingCycle ?? withCycleClockTimes(defaultPendingCycle(profile));
      await profileMutation.mutateAsync(withClockTemplate(profile));
      const target = await syncPendingCycle(cycle);
      invalidateBillingData(queryClient);
      const report = await runBillingForCycle(target);
      invalidateBillingData(queryClient);
      const base = [
        `คำนวณแล้ว: ${formatKwh(report.totalKWh)} หน่วย · ${formatBaht(report.breakdown.grandTotal)} บาท · Ft ${formatMonthKeyBE(report.ftMonthKey)}`,
        preliminaryLabel(report),
        forecastLabel(report),
      ]
        .filter(Boolean)
        .join(' · ');
      const note = incompleteNote(report, target.startAt);
      if (note) {
        message.warning(`${base} — ${note} — ลองอัปโหลดไฟล์ export จาก eWeLink`, 8);
      } else {
        message.success(base);
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'คำนวณไม่สำเร็จ');
    } finally {
      setCalcLoading(false);
    }
  };

  const onSave = async () => {
    try {
      if (profile.ftManualBahtPerKwh != null) {
        const monthKey = billingFtMonthKey(profile, pendingCycle);
        await ensureFtForMonth(monthKey, profile.tariffId, profile);
      }
      const cycle = pendingCycle ?? withCycleClockTimes(defaultPendingCycle(profile));
      await profileMutation.mutateAsync(withClockTemplate(profile));
      await syncPendingCycle(cycle);
      invalidateBillingData(queryClient);
      message.success('บันทึกโปรไฟล์บิลแล้ว');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    }
  };

  if (profileLoading || ftTableLoading) {
    return (
      <Card title="ประมาณการค่าไฟ (กฟน.)">
        <Text type="secondary">กำลังโหลดการตั้งค่าบิล…</Text>
      </Card>
    );
  }

  return (
    <Card title="ประมาณการค่าไฟ (กฟน.)">
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          message="รวมหน่วยจากอุปกรณ์ที่ติ๊กเป็นบิลเดียว · รองรับประเภท กฟน. แบบไม่ใช่ TOU"
        />

        {!auth?.authenticated ? (
          <Alert
            type="warning"
            showIcon
            message="ล็อกอิน eWeLink จาก popup ก่อน เพื่อเลือกรายการอุปกรณ์"
          />
        ) : null}

        <ImportReminder devices={deviceList} />

        <DeviceSelector
          devices={devices}
          value={profile.deviceIds}
          onChange={(deviceIds) => setProfile({ ...profile, deviceIds })}
        />

        <CycleTemplateForm
          template={profile.template}
          cycle={pendingCycle}
          onChange={({ template, cycle }) => {
            setProfile({ ...profile, template });
            setDraftCycle(cycle);
          }}
        />

        <TariffSelector
          value={profile.tariffId}
          onChange={(tariffId) => setProfile({ ...profile, tariffId })}
        />

        {tariffNeedsDemand(profile.tariffId) ? (
          <DemandInput
            tariffId={profile.tariffId}
            value={profile.demandKwManual}
            onChange={(demandKwManual) => setProfile({ ...profile, demandKwManual })}
          />
        ) : null}

        <FtSettingsPanel
          profile={profile}
          pendingCycle={pendingCycle}
          ftLabel={ftLabel}
          ftLoading={ftLoading}
          onProfileChange={setProfile}
          onRefreshFt={() => void onRefreshFt()}
        />

        <BillingActions
          deviceCount={profile.deviceIds.length}
          tariffId={profile.tariffId}
          ftLabel={ftLabel}
          saving={profileMutation.isPending}
          calcLoading={calcLoading}
          onSave={() => void onSave()}
          onRunBilling={() => void onRunBilling()}
        />
      </Space>
    </Card>
  );
}
