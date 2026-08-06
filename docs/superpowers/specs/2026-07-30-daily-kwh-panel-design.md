# Design: ประวัติหน่วยรายวัน (แทน HoursKwhPanel)

| รายการ | ค่า |
|--------|-----|
| วันที่ | 2026-07-30 |
| สถานะ | Approved + ponytail gate ผ่าน (2026-07-30) — ready for plan |
| พื้นที่ | Options page — แผงดูประวัติหน่วย |
| นอกขอบเขต | Billing aggregate / cycle close / PDF / popup |

## 1. เป้าหมาย

เปลี่ยนแผงดูประวัติหน่วยจาก**รายชั่วโมง** (`hoursKwhData` + รอบบิล) เป็น**รายวัน** (`hundredDaysKwhData` + ช่วงวันอิสระ) ให้ใช้งานง่ายขึ้น: เลือกมิเตอร์ → เลือกช่วงวัน → ดึง → ดูตาราง

## 2. มติที่ล็อกแล้ว

| หัวข้อ | มติ |
|--------|-----|
| หน่วยเวลา | รายวัน — ไม่มีคอลัมน์ / ตัวเลือกชั่วโมง |
| การเลือกช่วง | Date range (จาก–ถึง) อิสระ ไม่ผูกรอบบิล |
| แหล่งข้อมูล | `hundredDaysKwhData` ผ่าน `requestHundredDaysKwh` (~100 วัน) |
| ขอบวัน | ทั้งวันปฏิทิน Asia/Bangkok รวมวันเริ่มและวันสิ้น |
| แนวทางโค้ด | แทนที่ `HoursKwhPanel` (ไม่เก็บแผงรายชั่วโมงคู่กัน) |
| Visual language | คง MegaMan.EXE / Ant Design / `tokens` เดิม — โฟกัส UX ไม่รีดีไซน์ทั้งแอป |

## 3. สถาปัตยกรรม

```text
Options (index.tsx)
  └─ DailyKwhPanel (เขียนทับ HoursKwhPanel)
        ├─ UI: meter Select + RangePicker (+ preset 7/30) + fetch + summary + Table
        ├─ API: requestHundredDaysKwh (เส้นทางเดียวกับ aggregate)
        ├─ parse: parseHundredDaysKwhData
        └─ rows: buildDailyKwhRows / filterDailyKwhRowsByDateRange
```

- Domain helpers: `src/billing/dailyKwhRows.ts` (build + filter เท่านั้น; sum = `reduce` ใน panel)
- ไม่ reuse `sumProratedDailyKwh` — แผงแสดง**ยอดเต็มวัน** ไม่ใช่ prorate ขอบรอบบิล

## Ponytail gate resolutions

| ตัด | เหตุผล | เพิ่มเมื่อ |
|-----|--------|-----------|
| Preset `ทั้งที่มี` | 7/30 + RangePicker พอ | คนขอช่วงยาวบ่อย |
| Skeleton ตาราง | ปุ่ม `loading` พอ | ดึงช้าจน UX แย่จริง |
| Size changer / pageSize พิเศษ | แถวน้อย | ตารางโตเกิน 100 |
| `sumDailyKwhRows` export | `reduce` ใน panel | มี caller ที่ 2 |
| ไฟล์แผงคู่ + cleanup docs รายชั่วโมง | อยู่นอกรอบ | อยากเก็บเอกสารอ้างอิง |
| Design token / chart / CSV | นอกสเปก | มีคำขอ |

## 4. Data model

```ts
type DailyKwhRow = {
  key: string;
  /** Start of calendar day Asia/Bangkok (ms) */
  dayStartMs: number;
  /** Display date, Gregorian eWeLink-style: YYYY/MM/DD */
  date: string;
  consumption: number;
};
```

### Mapping จาก API

- `parseHundredDaysKwhData(hex)` → `number[]` โดย index `0` = วันปัจจุบัน (เทียบ `asOfMs`), แล้วถอยหลังทีละวัน
- `buildDailyKwhRows(dailyKwh, asOfMs)` → แถวเรียงวันเก่า → ใหม่ (เหมือน hours panel)
- Filter ด้วยช่วงที่เลือก: รวมวัน `D` ถ้า `dayStartMs` อยู่ใน `[rangeStartDay, rangeEndDay]` (ทั้งสองปลาย inclusive ตามปฏิทินไทย)

### ขีดจำกัดอุปกรณ์

- บัฟเฟอร์สูงสุด ~100 วัน — ถ้าช่วงที่เลือกเริ่มก่อนวันเก่าสุดที่มี → เตือนสั้นๆ และแสดงเฉพาะวันที่ซ้อนกับข้อมูลที่มี

## 5. UI / UX

อ้างอิง ui-ux-pro-max (labels, loading, empty states, locale dates) + `design.md` / `tokens`

### 5.1 Controls (เรียงซ้าย→ขวา / ขึ้น→ลง บนจอแคบ)

| องค์ประกอบ | พฤติกรรม |
|------------|----------|
| Label + Select มิเตอร์ | พลังงานเมตรเท่านั้น (`isEnergyMeterDevice`); auto-select ถ้ามีเครื่องเดียว |
| Label + `DatePicker.RangePicker` | locale `beDatePickerLocale`; โซน Asia/Bangkok; format ปี พ.ศ. ตามธีมเดิม |
| Presets | `7 วัน` · `30 วัน` เท่านั้น — `end = วันนี้`, `start = end − (N−1)` |
| ปุ่ม `ดึงข้อมูล` | primary + `loading`; disabled เมื่อไม่ล็อกอิน / ไม่มีมิเตอร์ / ไม่มีช่วงวัน |

ค่าเริ่มต้นช่วงวัน: **30 วันปฏิทิน inclusive** (`start = today−29`, `end = today`, Asia/Bangkok)

### 5.2 Summary (หลังดึงสำเร็จ)

บรรทัดสั้น: ชื่อมิเตอร์ · เวลาที่ดึง · **รวม X.XX หน่วย** · N วัน — ใช้ `formatKwh`

### 5.3 Table

| คอลัมน์ | เนื้อหา |
|---------|---------|
| วันที่ | `date` (mono) |
| หน่วย (kWh) | `consumption` 2 ทศนิยม (mono), align right |

- `pagination={{ pageSize: 31 }}` คงที่ — ไม่มี size changer
- `scroll={{ y: 420 }}` + wrapper ไม่ทะลุ viewport

### 5.4 States

| สถานะ | UI |
|-------|-----|
| ยังไม่ล็อกอิน | Alert เตือนให้ล็อกอินจาก popup |
| ไม่มีมิเตอร์ | Text secondary |
| ยังไม่เคยดึง | Empty บรรทัดเดียว: “เลือกมิเตอร์และช่วงวัน แล้วกดดึงข้อมูล” |
| Loading | ปุ่ม `loading` เท่านั้น (ไม่ skeleton) |
| ช่วงนอกบัฟเฟอร์ / filter ว่าง | Alert warning เดียว (รวม partial + empty หลังดึง) |
| Error | `message.error` ด้วยข้อความจาก API |

### 5.5 Copy (ภาษาไทย)

- หัวการ์ด: **ประวัติหน่วยรายวัน**
- ลบข้อความ half-open / รอบบิล / 31 ชม. ของแผงเก่า
- Info สั้นได้: “POWCT เก็บรายวันย้อนหลังได้ประมาณ 100 วัน”

## 6. File changes (คาดการณ์)

| การกระทำ | ไฟล์ |
|----------|------|
| เพิ่ม | `src/billing/dailyKwhRows.ts` + `dailyKwhRows.test.ts` |
| เขียนทับ | `src/pages/billing/HoursKwhPanel.tsx` → เนื้อหา DailyKwhPanel (rename ไฟล์เป็น `DailyKwhPanel.tsx` ได้) |
| แก้ | `src/pages/options/index.tsx` — lazy import ให้ชี้แผงใหม่ |
| คงไว้ | `parseHundredDays.ts`, `requestHundredDaysKwh`, `aggregate` / hourly helpers |

หมายเหตุ: `aggregate.ts` ยังใช้ hourly + daily — **อย่าลบ** `requestHoursKwh` / `hoursKwhRows`

## 7. Error handling

- คัดลอกเส้นทาง apikey + `requestHundredDaysKwh` จาก aggregate / แผงเก่า — ไม่สร้าง helper ใหม่
- ไม่มี `hundredDaysKwhData`: ข้อความว่าอุปกรณ์ไม่คืนข้อมูลรายวัน
- Network / WS fail: `err.message`

## 8. Testing

| ชั้น | ครอบคลุม |
|------|----------|
| Unit | `buildDailyKwhRows` ลำดับวัน + date format; filter inclusive; ข้ามเดือน |
| Unit (มีอยู่แล้ว) | `parseHundredDaysKwhData` — ไม่ซ้ำ |
| Manual | Options: มิเตอร์, preset 7/30, ดึง, ช่วงนอกบัฟเฟอร์, ยังไม่ล็อกอิน |

## 9. Success criteria

1. ผู้ใช้ดูประวัติรายวันได้โดย**ไม่ต้อง**มี/เลือกรอบบิล  
2. ตารางไม่มีคอลัมน์ชั่วโมง  
3. เลือกช่วงวัน + preset ใช้งานได้  
4. รวมหน่วยและจำนวนวันอ่านชัดหลังดึง  
5. ระบบปิดรอบบิล (`aggregate` / catch-up) ไม่พัง  

## 10. Out of scope

- กราฟ / chart  
- Export CSV  
- เปลี่ยนสูตรบิลหรือ prorate  
- Dark mode / รีแบรนด์  
- แผงรายชั่วโมงคู่ขนาน  
