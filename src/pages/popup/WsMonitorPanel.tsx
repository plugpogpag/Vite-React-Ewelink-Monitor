import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Space, Typography } from 'antd';
import dayjs from 'dayjs';
import { useWsTrafficLog } from '@/hooks/useWsTrafficLog';
import type { WsConnectionState } from '@/utils/ewelinkRealtime';
import {
  findDuplicateDSeqEntryIds,
  type WsTrafficEntry,
} from '@/utils/ewelinkWsTraffic';
import { tokens } from '@/theme/theme';

const { Text } = Typography;

const TERMINAL_BG = '#0f1419';
const TERMINAL_FG = '#c8d0d8';
const IN_COLOR = '#4fc3f7';
const OUT_COLOR = '#6bcb77';
const DUP_BG = 'rgba(255, 193, 7, 0.14)';
const DUP_BORDER = tokens.brand.accent;

function formatBody(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function statusLabel(state: WsConnectionState): string {
  switch (state) {
    case 'open':
      return 'Connected';
    case 'connecting':
      return 'Connecting…';
    case 'closed':
      return 'Disconnected';
    default:
      return 'Idle';
  }
}

function statusColor(state: WsConnectionState): string {
  switch (state) {
    case 'open':
      return OUT_COLOR;
    case 'connecting':
      return '#ffc107';
    case 'closed':
      return '#e53935';
    default:
      return '#6a7a88';
  }
}

const EntryView = memo(function EntryView({
  entry,
  duplicateDSeq,
}: {
  entry: WsTrafficEntry;
  duplicateDSeq: boolean;
}) {
  const dirColor = entry.direction === 'in' ? IN_COLOR : OUT_COLOR;
  const dir = entry.direction === 'in' ? 'IN' : 'OUT';
  const body = useMemo(() => formatBody(entry.raw), [entry.raw]);
  return (
    <div
      style={{
        borderBottom: '1px solid #243039',
        borderLeft: duplicateDSeq ? `3px solid ${DUP_BORDER}` : '3px solid transparent',
        background: duplicateDSeq ? DUP_BG : undefined,
        marginLeft: -4,
        padding: '6px 0 6px 6px',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}
    >
      <span style={{ color: dirColor, fontWeight: 600 }}>{dir}</span>{' '}
      <span style={{ color: '#6a7a88' }}>{dayjs(entry.ts).format('HH:mm:ss')}</span>
      {duplicateDSeq ? (
        <>
          {' '}
          <span style={{ color: DUP_BORDER, fontWeight: 700 }}>d_seq ซ้ำ</span>
        </>
      ) : null}
      {'\n'}
      {body}
    </div>
  );
});

type WsMonitorPanelProps = {
  source?: 'cloud' | 'lan';
  connectionState?: WsConnectionState;
};

export default function WsMonitorPanel({
  source = 'cloud',
  connectionState: connectionStateProp,
}: WsMonitorPanelProps) {
  const log = useWsTrafficLog();
  const connectionState = connectionStateProp ?? log.connectionState;
  const { entries, clear } = log;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const [userPinned, setUserPinned] = useState(false);
  const duplicateIds = useMemo(
    () => (source === 'lan' ? new Set<string>() : findDuplicateDSeqEntryIds(entries)),
    [entries, source],
  );

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 40;
    stickToBottomRef.current = atBottom;
    setUserPinned(!atBottom);
  };

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [entries]);

  return (
    <Space direction="vertical" size="small" style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 12 }}>
          <span style={{ color: statusColor(connectionState) }}>●</span>{' '}
          {source === 'lan' ? 'LAN · ' : ''}
          {statusLabel(connectionState)} · {entries.length} msgs
          {duplicateIds.size > 0 ? ` · ${duplicateIds.size} d_seq ซ้ำ` : ''}
          {userPinned ? ' · paused scroll' : ''}
        </Text>
        <Button size="small" onClick={clear}>
          ล้าง
        </Button>
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        style={{
          background: TERMINAL_BG,
          color: TERMINAL_FG,
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontSize: 11,
          lineHeight: 1.4,
          borderRadius: 8,
          padding: 10,
          maxHeight: 420,
          overflow: 'auto',
          minHeight: 200,
        }}
      >
        {entries.length === 0 ? (
          <Text style={{ color: '#6a7a88', fontSize: 12 }}>
            {source === 'lan'
              ? 'ยังไม่มี message — รอ snapshot จาก LAN agent หรือสั่งสวิตช์'
              : 'ยังไม่มี message — เปิดแท็บอุปกรณ์หรือรอการเชื่อมต่อ'}
          </Text>
        ) : (
          entries.map((e) => (
            <EntryView
              key={e.id}
              entry={e}
              duplicateDSeq={duplicateIds.has(e.id)}
            />
          ))
        )}
      </div>
    </Space>
  );
}
