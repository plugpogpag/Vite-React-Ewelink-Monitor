import { useMemo, useState, type ReactNode } from 'react';
import { Button, Card, List, Popconfirm, Space, Table, Tag, Typography, message } from 'antd';
import { enrichPerDeviceNames } from '@/billing/deviceNames';
import { mergePerDeviceCosts } from '@/billing/perDeviceCost';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import FilePdfOutlined from '@ant-design/icons/es/icons/FilePdfOutlined';
import { openPrintReport } from '@/billing/printReport';
import { formatBaht, formatFtRate, formatKwh, formatPercent, kwhSharePercent } from '@/billing/moneyFormat';
import type { BillingCycle, BillingReport } from '@/billing/types';
import {
  useBillingCyclesQuery,
  useBillingReportsQuery,
  useDeleteBillingCycleMutation,
} from '@/hooks/useBillingQuery';
import { useAuthStatusQuery, useFamiliesQuery } from '@/hooks/useAuthQuery';
import { useDevicesQuery } from '@/hooks/useDevicesQuery';
import { formatBangkokRange, formatMonthKeyBE } from '@/utils/dateFormat';
import { tokens } from '@/theme/theme';
import { CYCLE_STATUS_LABEL, forecastLabel, incompleteNote, preliminaryLabel } from './billingSummaryUtils';

const { Text, Title } = Typography;

function formatRange(startAt: number, endAt: number): string {
  return formatBangkokRange(startAt, endAt);
}

const STATUS_COLOR: Record<BillingCycle['status'], string> = {
  pending: 'processing',
  completed: 'success',
  failed: 'error',
};

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

type SummaryRow = { label: string; amount: number; strong?: boolean };

function tableWrap(children: ReactNode) {
  return (
    <div
      style={{
        border: `1px solid ${tokens.border}`,
        borderRadius: tokens.radius,
        overflow: 'hidden',
        background: tokens.surface,
      }}
    >
      {children}
    </div>
  );
}

export default function BillingHistory() {
  const { data: auth } = useAuthStatusQuery();
  const authenticated = auth?.authenticated ?? false;
  const { data: families = [] } = useFamiliesQuery(authenticated);
  const familyId = families[0]?.id;
  const { data: deviceList = [] } = useDevicesQuery(familyId);

  const deviceNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of deviceList) {
      map[d.itemData.deviceid] = d.itemData.name?.trim() || d.itemData.deviceid;
    }
    return map;
  }, [deviceList]);

  const { data: cycles = [], isLoading: cyclesLoading } = useBillingCyclesQuery();
  const { data: reports = {}, isLoading: reportsLoading } = useBillingReportsQuery();
  const deleteMutation = useDeleteBillingCycleMutation();
  const [selected, setSelected] = useState<BillingReport | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const onOpen = (cycleId: string) => {
    const report = reports[cycleId];
    if (!report) {
      message.warning('รอบนี้ยังไม่มีรายงาน');
      return;
    }
    setSelected(report);
  };

  const selectedPerDevice = useMemo(() => {
    if (!selected) return [];
    const named = enrichPerDeviceNames(selected.perDevice, deviceNameById);
    return mergePerDeviceCosts(named, selected.breakdown);
  }, [selected, deviceNameById]);

  const selectedNotes = selected
    ? [
        preliminaryLabel(selected),
        forecastLabel(selected),
        incompleteNote(selected, cycles.find((c) => c.id === selected.cycleId)?.startAt),
      ].filter(Boolean)
    : [];

  const onDelete = async (cycle: BillingCycle) => {
    setDeletingId(cycle.id);
    try {
      await deleteMutation.mutateAsync(cycle.id);
      if (selected?.cycleId === cycle.id) {
        setSelected(null);
      }
      message.success('ลบรอบบิลแล้ว');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'ลบรอบบิลไม่สำเร็จ');
    } finally {
      setDeletingId(null);
    }
  };

  const deleteConfirmTitle =
    'ลบรอบบิลนี้และรายงานที่เกี่ยวข้อง? การกระทำนี้ย้อนกลับไม่ได้';

  const onPdf = async (report: BillingReport) => {
    const cycle = cycles.find((c) => c.id === report.cycleId);
    const perDevice = mergePerDeviceCosts(
      enrichPerDeviceNames(report.perDevice, deviceNameById),
      report.breakdown,
    );
    await openPrintReport({
      cycleLabel: [
        cycle ? formatRange(cycle.startAt, cycle.endAt) : report.cycleId,
        preliminaryLabel(report),
      ]
        .filter(Boolean)
        .join(' · '),
      tariffId: report.tariffId,
      ftMonthKey: report.ftMonthKey ?? '—',
      ftBahtPerKwh: report.ftBahtPerKwh,
      ftSource: report.ftSource,
      totalKWh: report.totalKWh,
      perDevice,
      energyLines: report.breakdown.energyLines,
      serviceCharge: report.breakdown.serviceCharge,
      demandCharge: report.breakdown.demandCharge,
      baseTotal: report.breakdown.baseTotal,
      ftCharge: report.breakdown.ftCharge,
      vat: report.breakdown.vat,
      grandTotal: report.breakdown.grandTotal,
      disclaimer:
        'ราคาประมาณการตามอัตรา กฟน. (ไม่รวมส่วนลดนโยบายรัฐ) — ไม่ใช่ใบแจ้งหนี้ทางการ และช่วงที่มิเตอร์ไม่มีประวัติชั่วโมงครบอาจทำให้ยอดไม่สมบูรณ์',
    });
  };

  if (cyclesLoading || reportsLoading) {
    return (
      <Card title="ประวัติรอบบิล" id="billing-history">
        <Text type="secondary">กำลังโหลดประวัติ…</Text>
      </Card>
    );
  }

  return (
    <Card title="ประวัติรอบบิล" id="billing-history">
      <List
        dataSource={cycles}
        locale={{ emptyText: 'ยังไม่มีรอบบิล' }}
        renderItem={(cycle) => {
          const report = reports[cycle.id];
          const actions = [
            <Button key="view" type="link" onClick={() => onOpen(cycle.id)}>
              ดู
            </Button>,
            ...(report
              ? [
                  <Button
                    key="pdf"
                    type="link"
                    icon={<FilePdfOutlined />}
                    onClick={() => void onPdf(report)}
                  >
                    PDF
                  </Button>,
                ]
              : []),
            <Popconfirm
              key="delete"
              title={
                cycle.status === 'pending'
                  ? 'รอบนี้ยังเปิดอยู่ — ลบแล้วระบบจะสร้างรอบใหม่เมื่อเปิด extension อีกครั้ง'
                  : deleteConfirmTitle
              }
              okText="ลบ"
              cancelText="ยกเลิก"
              okButtonProps={{ danger: true }}
              onConfirm={() => void onDelete(cycle)}
            >
              <Button
                type="link"
                danger
                icon={<DeleteOutlined />}
                loading={deletingId === cycle.id}
              >
                ลบ
              </Button>
            </Popconfirm>,
          ];
          return (
            <List.Item actions={actions}>
              <List.Item.Meta
                title={
                  <Space>
                    <Text>{formatRange(cycle.startAt, cycle.endAt)}</Text>
                    <Tag color={STATUS_COLOR[cycle.status]}>
                      {report?.waiting ? 'รอไฟล์นำเข้า' : CYCLE_STATUS_LABEL[cycle.status]}
                    </Tag>
                  </Space>
                }
                description={
                  report
                    ? `${formatKwh(report.totalKWh)} หน่วย · ${formatBaht(report.breakdown.grandTotal)} บาท · Ft ${formatFtRate(report.ftBahtPerKwh)}${report.asOfMs == null ? '' : ` · ${preliminaryLabel(report)}`}`
                    : 'ยังไม่ได้คำนวณ'
                }
              />
            </List.Item>
          );
        }}
      />

      {selected ? (
        <Card
          size="small"
          style={{ marginTop: 16, borderColor: tokens.border }}
          title={<Title level={5} style={{ margin: 0 }}>รายละเอียดรอบ</Title>}
          extra={
            <Button icon={<FilePdfOutlined />} onClick={() => void onPdf(selected)}>
              Export PDF
            </Button>
          }
        >
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              ประเภท {selected.tariffId} · Ft เดือน {formatMonthKeyBE(selected.ftMonthKey ?? '—')} ·{' '}
              {formatFtRate(selected.ftBahtPerKwh)} บาท/หน่วย ({selected.ftSource})
              <br />
              รวม {formatKwh(selected.totalKWh)} kWh · {formatBaht(selected.breakdown.grandTotal)} บาท
              {selectedNotes.map((note) => (
                <span key={note} style={{ display: 'block' }}>
                  {note}
                </span>
              ))}
            </Text>

            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>
                หน่วยต่อมิเตอร์
              </Text>
              <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
                ค่าไฟต่อเครื่อง = สัดส่วนหน่วย × ยอดรวมทั้งบิล (รวมค่าบริการ Ft VAT)
              </Text>
              {tableWrap(
                <Table
                  size="small"
                  pagination={false}
                  rowKey="deviceId"
                  dataSource={selectedPerDevice}
                  columns={[
                    {
                      title: 'มิเตอร์',
                      dataIndex: 'name',
                      render: (name: string | undefined, row) => name ?? row.deviceId,
                    },
                    {
                      title: 'แหล่งข้อมูล',
                      dataIndex: 'source',
                      width: 110,
                      render: (v: string | undefined) => v ?? '—',
                    },
                    {
                      title: 'หน่วย (kWh)',
                      dataIndex: 'kWh',
                      align: 'right',
                      render: (v: number) => <Text style={mono}>{formatKwh(v)}</Text>,
                    },
                    {
                      title: '%',
                      key: 'sharePercent',
                      align: 'right',
                      width: 72,
                      render: (_: unknown, row) => (
                        <Text style={mono}>
                          {formatPercent(kwhSharePercent(row.kWh, selected.totalKWh))}
                        </Text>
                      ),
                    },
                    {
                      title: 'ค่าไฟ (บาท)',
                      dataIndex: 'amountBaht',
                      align: 'right',
                      render: (v: number) => <Text style={mono}>{formatBaht(v)}</Text>,
                    },
                  ]}
                  summary={() => (
                    <Table.Summary>
                      <Table.Summary.Row>
                        <Table.Summary.Cell index={0}>
                          <Text strong>รวม</Text>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={1} />
                        <Table.Summary.Cell index={2} align="right">
                          <Text strong style={mono}>
                            {formatKwh(selected.totalKWh)}
                          </Text>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={3} align="right">
                          <Text strong style={mono}>
                            {formatPercent(selected.totalKWh > 0 ? 100 : 0)}
                          </Text>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={4} align="right">
                          <Text strong style={mono}>
                            {formatBaht(selected.breakdown.grandTotal)}
                          </Text>
                        </Table.Summary.Cell>
                      </Table.Summary.Row>
                    </Table.Summary>
                  )}
                />,
              )}
            </div>

            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>
                ค่าพลังงานรายขั้น
              </Text>
              {tableWrap(
                <Table
                  size="small"
                  pagination={false}
                  rowKey="label"
                  dataSource={selected.breakdown.energyLines}
                  columns={[
                    { title: 'รายการ', dataIndex: 'label' },
                    {
                      title: 'หน่วย',
                      dataIndex: 'kWh',
                      align: 'right',
                      width: 100,
                      render: (v: number) => <Text style={mono}>{formatKwh(v)}</Text>,
                    },
                    {
                      title: '%',
                      key: 'sharePercent',
                      align: 'right',
                      width: 72,
                      render: (_: unknown, row: { kWh: number }) => (
                        <Text style={mono}>
                          {formatPercent(kwhSharePercent(row.kWh, selected.totalKWh))}
                        </Text>
                      ),
                    },
                    {
                      title: 'บาท/หน่วย',
                      dataIndex: 'rateBahtPerKwh',
                      align: 'right',
                      width: 100,
                      render: (v: number) => <Text style={mono}>{formatFtRate(v)}</Text>,
                    },
                    {
                      title: 'บาท',
                      dataIndex: 'amountBaht',
                      align: 'right',
                      width: 110,
                      render: (v: number) => <Text style={mono}>{formatBaht(v)}</Text>,
                    },
                  ]}
                  summary={() => {
                    const energyKWh = selected.breakdown.energyLines.reduce(
                      (sum, row) => sum + row.kWh,
                      0,
                    );
                    const energyBaht = selected.breakdown.energyLines.reduce(
                      (sum, row) => sum + row.amountBaht,
                      0,
                    );
                    return (
                      <Table.Summary>
                        <Table.Summary.Row>
                          <Table.Summary.Cell index={0}>
                            <Text strong>รวม</Text>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={1} align="right">
                            <Text strong style={mono}>
                              {formatKwh(energyKWh)}
                            </Text>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={2} align="right">
                            <Text strong style={mono}>
                              {formatPercent(energyKWh > 0 ? 100 : 0)}
                            </Text>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={3} />
                          <Table.Summary.Cell index={4} align="right">
                            <Text strong style={mono}>
                              {formatBaht(energyBaht)}
                            </Text>
                          </Table.Summary.Cell>
                        </Table.Summary.Row>
                      </Table.Summary>
                    );
                  }}
                />,
              )}
            </div>

            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>
                สรุปค่าใช้จ่าย
              </Text>
              {tableWrap(
                <Table
                  size="small"
                  pagination={false}
                  rowKey="label"
                  showHeader={false}
                  dataSource={
                    [
                      { label: 'ค่าพลังงานรวม', amount: selected.breakdown.energySubtotal },
                      { label: 'ค่าบริการ', amount: selected.breakdown.serviceCharge },
                      ...(selected.breakdown.demandCharge > 0
                        ? [{ label: 'ค่า Demand', amount: selected.breakdown.demandCharge }]
                        : []),
                      { label: 'ค่าฐาน (ก่อน Ft)', amount: selected.breakdown.baseTotal },
                      { label: 'ค่า Ft', amount: selected.breakdown.ftCharge },
                      { label: 'VAT 7%', amount: selected.breakdown.vat },
                      { label: 'รวมทั้งสิ้น', amount: selected.breakdown.grandTotal, strong: true },
                    ] satisfies SummaryRow[]
                  }
                  columns={[
                    {
                      dataIndex: 'label',
                      render: (v: string, row: SummaryRow) => (
                        <Text strong={row.strong}>{v}</Text>
                      ),
                    },
                    {
                      dataIndex: 'amount',
                      align: 'right',
                      render: (v: number, row: SummaryRow) => (
                        <Text strong={row.strong} style={mono}>
                          {formatBaht(v)}
                        </Text>
                      ),
                    },
                  ]}
                />,
              )}
            </div>
          </Space>
        </Card>
      ) : null}
    </Card>
  );
}
