import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Table, Typography } from 'antd';
import ErrorBoundary from '@/components/ErrorBoundary';
import { loadPrintPayload, type PrintableReport } from '@/billing/printReport';
import { formatBaht, formatFtRate, formatKwh, formatPercent, kwhSharePercent } from '@/billing/moneyFormat';
import { formatMonthKeyBE } from '@/utils/dateFormat';
import '@/theme/dayjs';
import '@fontsource/noto-sans-thai/thai-400.css';
import '@fontsource/noto-sans-thai/thai-600.css';

const { Title, Text, Paragraph } = Typography;

function PrintApp() {
  const [report, setReport] = useState<PrintableReport | null>(null);

  useEffect(() => {
    void loadPrintPayload().then(setReport);
  }, []);

  if (!report) {
    return <Paragraph style={{ padding: 24 }}>กำลังโหลดรายงาน…</Paragraph>;
  }

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: 24, fontFamily: '"Noto Sans Thai", sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={3} style={{ margin: 0 }}>
          ประมาณการค่าไฟฟ้า
        </Title>
        <Button className="no-print" type="primary" onClick={() => window.print()}>
          พิมพ์ / บันทึก PDF
        </Button>
      </div>
      <Paragraph type="secondary">{report.cycleLabel}</Paragraph>
      <Paragraph>
        ประเภทมิเตอร์: <Text strong>{report.tariffId}</Text>
        <br />
        Ft เดือน: <Text strong>{formatMonthKeyBE(report.ftMonthKey)}</Text>
        <br />
        Ft: <Text strong>{formatFtRate(report.ftBahtPerKwh)}</Text> บาท/หน่วย ({report.ftSource})
        <br />
        รวมหน่วย: <Text strong>{formatKwh(report.totalKWh)}</Text> kWh
      </Paragraph>

      <Title level={5}>หน่วยต่ออุปกรณ์</Title>
      <Paragraph type="secondary" style={{ fontSize: 12, marginTop: -8 }}>
        ค่าไฟต่อเครื่อง = สัดส่วนหน่วย × ยอดรวมทั้งบิล (รวมค่าบริการ Ft VAT)
      </Paragraph>
      <Table
        size="small"
        pagination={false}
        rowKey="deviceId"
        dataSource={report.perDevice}
        columns={[
          {
            title: 'มิเตอร์',
            dataIndex: 'name',
            render: (name: string | undefined, row) => name ?? row.deviceId,
          },
          {
            title: 'หน่วย (kWh)',
            dataIndex: 'kWh',
            align: 'right',
            render: (v: number) => formatKwh(v),
          },
          {
            title: '%',
            key: 'sharePercent',
            align: 'right',
            render: (_: unknown, row) =>
              formatPercent(kwhSharePercent(row.kWh, report.totalKWh)),
          },
          {
            title: 'ค่าไฟ (บาท)',
            dataIndex: 'amountBaht',
            align: 'right',
            render: (v: number | undefined) => (v != null ? formatBaht(v) : '—'),
          },
        ]}
        summary={() => (
          <Table.Summary>
            <Table.Summary.Row>
              <Table.Summary.Cell index={0}>
                <Text strong>รวม</Text>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right">
                <Text strong>{formatKwh(report.totalKWh)}</Text>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={2} align="right">
                <Text strong>{formatPercent(report.totalKWh > 0 ? 100 : 0)}</Text>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={3} align="right">
                <Text strong>{formatBaht(report.grandTotal)}</Text>
              </Table.Summary.Cell>
            </Table.Summary.Row>
          </Table.Summary>
        )}
      />

      <Title level={5}>ค่าพลังงานรายขั้น</Title>
      <Table
        size="small"
        pagination={false}
        rowKey="label"
        dataSource={report.energyLines}
        columns={[
          { title: 'รายการ', dataIndex: 'label' },
          {
            title: 'หน่วย',
            dataIndex: 'kWh',
            align: 'right',
            render: (v: number) => formatKwh(v),
          },
          {
            title: '%',
            key: 'sharePercent',
            align: 'right',
            render: (_: unknown, row: { kWh: number }) =>
              formatPercent(kwhSharePercent(row.kWh, report.totalKWh)),
          },
          {
            title: 'บาท/หน่วย',
            dataIndex: 'rateBahtPerKwh',
            align: 'right',
            render: (v: number) => formatFtRate(v),
          },
          {
            title: 'บาท',
            dataIndex: 'amountBaht',
            align: 'right',
            render: (v: number) => formatBaht(v),
          },
        ]}
        summary={() => {
          const energyKWh = report.energyLines.reduce((sum, row) => sum + row.kWh, 0);
          const energyBaht = report.energyLines.reduce((sum, row) => sum + row.amountBaht, 0);
          return (
            <Table.Summary>
              <Table.Summary.Row>
                <Table.Summary.Cell index={0}>
                  <Text strong>รวม</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={1} align="right">
                  <Text strong>{formatKwh(energyKWh)}</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={2} align="right">
                  <Text strong>{formatPercent(energyKWh > 0 ? 100 : 0)}</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={3} />
                <Table.Summary.Cell index={4} align="right">
                  <Text strong>{formatBaht(energyBaht)}</Text>
                </Table.Summary.Cell>
              </Table.Summary.Row>
            </Table.Summary>
          );
        }}
      />

      <Paragraph style={{ marginTop: 16 }}>
        ค่าบริการ: {formatBaht(report.serviceCharge)} บาท
        <br />
        Demand: {formatBaht(report.demandCharge)} บาท
        <br />
        ค่าฐาน: {formatBaht(report.baseTotal)} บาท
        <br />
        ค่า Ft: {formatBaht(report.ftCharge)} บาท
        <br />
        VAT 7%: {formatBaht(report.vat)} บาท
        <br />
        <Text strong style={{ fontSize: 18 }}>
          รวม: {formatBaht(report.grandTotal)} บาท
        </Text>
      </Paragraph>

      <Paragraph type="secondary" style={{ fontSize: 12 }}>
        {report.disclaimer}
      </Paragraph>
    </div>
  );
}

function init() {
  const rootContainer = document.getElementById('app');
  if (!rootContainer) throw new Error("Can't find Print root element");
  createRoot(rootContainer).render(
    <StrictMode>
      <ErrorBoundary title="พิมพ์รายงานเกิดข้อผิดพลาด">
        <PrintApp />
      </ErrorBoundary>
    </StrictMode>,
  );
}

init();
