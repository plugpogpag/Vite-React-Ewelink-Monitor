export type ReleaseNote = {
  version: string;
  title: string;
  highlights: string[];
};

/** User-facing notes for the current shipping baseline (v1.0.0). */
export const CURRENT_RELEASE: ReleaseNote = {
  version: '1.0.1',
  title: 'รุ่นแรก',
  highlights: [
    'แดชบอร์ดอุปกรณ์แบบเรียลไทม์ใน popup — ดูสถานะ ควบคุมสวิตช์ และดูค่ามิเตอร์',
    'อัปเดตค่าวัดจาก WebSocket ใช้ d_seq กันซ้ำ — ค่าเดิมไม่กระพริบบนการ์ดอุปกรณ์',
    'แท็บ Monitor — ดูทราฟฟิก WebSocket ดิบ (เข้า/ออก); ไฮไลต์เฟรมที่ d_seq ซ้ำเพื่อดีบัก',
    'ประมาณการบิลไฟฟ้า กฟน. (ไม่รวม TOU) — รอบบิลที่ตั้งเอง, Ft อัตโนมัติ/มือ, ประวัติรอบ และ PDF',
    'สรุปรอบบิลปัจจุบันในแท็บบิลของ popup และตั้งค่าเต็มใน Options',
    'ประวัติพลังงาน — ดึงหน่วยรายวัน/รายชั่วโมง ตาราง สถิติ กราฟ (เส้น/แท่ง/พาย) และแผนที่ความร้อน',
    'นำเข้าไฟล์ประวัติจาก eWeLink และตั้งค่าการเชื่อมต่อบัญชีใน Options',
  ],
};
