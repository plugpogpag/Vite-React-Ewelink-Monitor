export type ReleaseNote = {
  version: string;
  title: string;
  highlights: string[];
};

/** Newest first — แท็บเกี่ยวกับแสดงทุกรุ่น ไม่ใช่แค่รุ่นปัจจุบัน */
export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '1.1.0',
    title: 'Cloud หรือ LAN',
    highlights: [
      'เลือกแหล่ง ออโต / cloud / LAN ได้จาก popup และ Options',
      'โหมด LAN: ดูมิเตอร์และสั่งสวิตช์บน Wi‑Fi บ้านได้แม้ไม่มีอินเทอร์เน็ต (ewelink-lan-agent บนเครื่องนี้หรือ Raspberry Pi ในวงบ้าน; snapshot สดทาง WebSocket)',
      'แท็บ Monitor ในโหมด LAN — ดู snapshot จาก agent WS และคำสั่งสวิตช์บน socket เดียวกัน',
      'โหมด cloud: พฤติกรรมเหมือน 1.0.x',
      'บิลและประวัติชั่วโมงยังใช้ cloud',
    ],
  },
  {
    version: '1.0.1',
    title: 'กันค่ามิเตอร์ซ้ำ',
    highlights: [
      'การ์ดอุปกรณ์ข้ามอัปเดตมิเตอร์เมื่อ d_seq ซ้ำ — ค่าเดิมไม่กระพริบ',
      'แท็บ Monitor ไฮไลต์เฟรมที่ d_seq ซ้ำ เพื่อดีบัก',
      'เพิ่มนโยบายความเป็นส่วนตัวสำหรับ Chrome Web Store',
    ],
  },
  {
    version: '1.0.0',
    title: 'รุ่นแรก',
    highlights: [
      'แดชบอร์ดอุปกรณ์แบบเรียลไทม์ใน popup — ดูสถานะ ควบคุมสวิตช์ และดูค่ามิเตอร์',
      'แท็บ Monitor — ดูทราฟฟิก WebSocket ดิบ (เข้า/ออก) สำหรับดีบักขณะเชื่อมต่อ',
      'ประมาณการบิลไฟฟ้า กฟน. (ไม่รวม TOU) — รอบบิลที่ตั้งเอง, Ft อัตโนมัติ/มือ, ประวัติรอบ และ PDF',
      'สรุปรอบบิลปัจจุบันในแท็บบิลของ popup และตั้งค่าเต็มใน Options',
      'ประวัติพลังงาน — ดึงหน่วยรายวัน/รายชั่วโมง ตาราง สถิติ กราฟ (เส้น/แท่ง/พาย) และแผนที่ความร้อน',
      'นำเข้าไฟล์ประวัติจาก eWeLink และตั้งค่าการเชื่อมต่อบัญชีใน Options',
    ],
  },
];

export const CURRENT_RELEASE = RELEASE_NOTES[0];
