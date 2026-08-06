import { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  List,
  Popconfirm,
  Select,
  Space,
  Typography,
  Upload,
  message,
} from 'antd';
import type { Dayjs } from 'dayjs';
import type { UploadFile } from 'antd/es/upload/interface';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import InboxOutlined from '@ant-design/icons/es/icons/InboxOutlined';
import { bangkokMs } from '@/billing/cycle';
import {
  newEnergyImportId,
  type EnergyImport,
} from '@/billing/energyImportStore';
import {
  parseEwelinkExportBuffer,
  type ParsedEwelinkExport,
} from '@/billing/parseEwelinkExport';
import {
  useDeleteEnergyImportMutation,
  useEnergyImportsQuery,
  useSaveEnergyImportMutation,
} from '@/hooks/useEnergyImportQuery';
import { useAuthStatusQuery, useFamiliesQuery } from '@/hooks/useAuthQuery';
import { useDevicesQuery } from '@/hooks/useDevicesQuery';
import { beDatePickerLocale } from '@/theme/dayjs';
import { bangkokDayjs } from '@/utils/dateFormat';
import { tokens } from '@/theme/theme';
import { isEnergyMeterDevice } from './DeviceSelector';

const { Text } = Typography;
const { Dragger } = Upload;

function startOfSelectedDayMs(d: Dayjs): number {
  return bangkokMs(d.year(), d.month() + 1, d.date(), 0, 0);
}

function formatBangkokDate(ms: number): string {
  return bangkokDayjs(ms).format('D MMM BBBB');
}

export default function EnergyImportPanel() {
  const { data: auth } = useAuthStatusQuery();
  const authenticated = auth?.authenticated ?? false;
  const { data: families = [] } = useFamiliesQuery(authenticated);
  const familyId = families[0]?.id;
  const { data: deviceList = [] } = useDevicesQuery(familyId);
  const { data: imports = [], isLoading } = useEnergyImportsQuery();
  const saveMutation = useSaveEnergyImportMutation();
  const deleteMutation = useDeleteEnergyImportMutation();

  const meters = useMemo(
    () =>
      deviceList
        .filter((d) => isEnergyMeterDevice(d.itemData))
        .map((d) => ({
          id: d.itemData.deviceid,
          name: d.itemData.name || d.itemData.deviceid,
          model: d.itemData.productModel,
        })),
    [deviceList],
  );

  const meterNameById = useMemo(
    () => Object.fromEntries(meters.map((m) => [m.id, m.name])),
    [meters],
  );

  const [deviceId, setDeviceId] = useState<string | undefined>();
  const [anchorDay, setAnchorDay] = useState<Dayjs | null>(null);
  const [parsed, setParsed] = useState<ParsedEwelinkExport | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileList, setFileList] = useState<UploadFile[]>([]);

  const resetDraft = () => {
    setParsed(null);
    setFileName('');
    setFileList([]);
    setAnchorDay(null);
  };

  const onFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const result = parseEwelinkExportBuffer(buffer, file.name);
      setParsed(result);
      setFileName(file.name);
      setAnchorDay(bangkokDayjs(result.oldestDayMs));
      message.success(`อ่านไฟล์ได้ ${result.points.length} ชั่วโมง`);
    } catch (err) {
      resetDraft();
      message.error(err instanceof Error ? err.message : 'อ่านไฟล์ไม่สำเร็จ');
    }
    return false;
  };

  const onSave = async () => {
    if (!deviceId) {
      message.warning('เลือกมิเตอร์ก่อน');
      return;
    }
    if (!parsed || !anchorDay) {
      message.warning('อัปโหลดไฟล์ XLSX ก่อน');
      return;
    }

    const meter = meters.find((m) => m.id === deviceId);
    const anchorDayMs = startOfSelectedDayMs(anchorDay);
    const record: EnergyImport = {
      id: newEnergyImportId(),
      deviceId,
      deviceName: meter?.name ?? deviceId,
      fileName,
      uploadedAt: Date.now(),
      anchorDayMs,
      oldestDayMs: parsed.oldestDayMs,
      newestDayMs: parsed.newestDayMs,
      points: parsed.points,
    };

    try {
      await saveMutation.mutateAsync(record);
      message.success('บันทึกไฟล์ import แล้ว — ใช้ตอนคำนวณบิล');
      resetDraft();
      setDeviceId(undefined);
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    }
  };

  const onDelete = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id);
      message.success('ลบไฟล์ import แล้ว');
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    }
  };

  return (
    <Card
      title="นำเข้าประวัติจาก eWeLink Web (XLSX)"
      styles={{ body: { paddingTop: 12 } }}
      style={{ borderColor: tokens.border }}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          message="อัปโหลดไฟล์ export จาก eWeLink Web"
          description={
            <>
              Export จาก{' '}
              <a href="https://web.ewelink.cc/#/home" target="_blank" rel="noopener noreferrer">
                web.ewelink.cc
              </a>{' '}
              ผูกกับมิเตอร์และตั้งวันเริ่มใช้ข้อมูล ระบบจะใช้ร่วมกับข้อมูลสด (~31 วัน) ตอนคำนวณบิล
            </>
          }
        />

        {!authenticated ? (
          <Alert type="warning" showIcon message="ล็อกอิน eWeLink จาก popup ก่อนเพื่อเลือกมิเตอร์" />
        ) : null}

        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
            มิเตอร์ (ไฟล์นี้ของใคร)
          </Text>
          <Select
            style={{ minWidth: 280 }}
            placeholder="เลือกมิเตอร์"
            value={deviceId}
            onChange={setDeviceId}
            options={meters.map((d) => ({
              value: d.id,
              label: `${d.name}${d.model ? ` · ${d.model}` : ''}`,
            }))}
            disabled={!authenticated || meters.length === 0}
          />
        </div>

        <Dragger
          accept=".xlsx,.xls,.csv"
          maxCount={1}
          fileList={fileList}
          beforeUpload={(file) => {
            setFileList([file as UploadFile]);
            void onFile(file);
            return false;
          }}
          onRemove={() => {
            resetDraft();
            return true;
          }}
          disabled={!authenticated}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">ลากไฟล์ XLSX/CSV มาวาง หรือคลิกเลือก</p>
          <p className="ant-upload-hint">
            รูปแบบคอลัมน์: date · time · consumption (kWh)
          </p>
        </Dragger>

        {parsed ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            ไฟล์ {fileName} · {parsed.points.length} ชั่วโมง ·{' '}
            {formatBangkokDate(parsed.oldestDayMs)} → {formatBangkokDate(parsed.newestDayMs)}
          </Text>
        ) : null}

        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
            วันเริ่มใช้ข้อมูลจากไฟล์ (รวมวันนี้)
          </Text>
          <DatePicker
            locale={beDatePickerLocale}
            format="D MMM BBBB"
            value={anchorDay}
            onChange={setAnchorDay}
            disabled={!parsed}
            minDate={parsed ? bangkokDayjs(parsed.oldestDayMs) : undefined}
            maxDate={parsed ? bangkokDayjs(parsed.newestDayMs) : undefined}
          />
          <Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12 }}>
            ข้อมูลก่อนวันนี้ในไฟล์จะไม่นำไปคำนวณ — ช่วงหลังวันนี้ใช้ทั้งหมดที่มีในไฟล์
          </Text>
        </div>

        <Button
          type="primary"
          loading={saveMutation.isPending}
          disabled={!deviceId || !parsed || !anchorDay}
          onClick={() => void onSave()}
        >
          บันทึก import
        </Button>

        <List
          loading={isLoading}
          header={<Text strong>ไฟล์ที่บันทึกแล้ว</Text>}
          locale={{ emptyText: 'ยังไม่มีไฟล์ import' }}
          dataSource={imports}
          renderItem={(item) => (
            <List.Item
              actions={[
                <Popconfirm
                  key="delete"
                  title="ลบไฟล์ import นี้?"
                  okText="ลบ"
                  cancelText="ยกเลิก"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => void onDelete(item.id)}
                >
                  <Button type="link" danger icon={<DeleteOutlined />}>
                    ลบ
                  </Button>
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                title={meterNameById[item.deviceId] ?? item.deviceName}
                description={
                  <>
                    {item.fileName}
                    <br />
                    เริ่มใช้ {formatBangkokDate(item.anchorDayMs)} ·{' '}
                    {formatBangkokDate(item.oldestDayMs)} → {formatBangkokDate(item.newestDayMs)} ·{' '}
                    {item.points.length} ชม.
                  </>
                }
              />
            </List.Item>
          )}
        />
      </Space>
    </Card>
  );
}
