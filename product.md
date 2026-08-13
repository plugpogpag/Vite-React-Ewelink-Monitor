# Product: eWeLink Monitor — มอนิเตอร์อุปกรณ์ + ประมาณการค่าไฟรอบมิเตอร์

เอกสารนี้คือ **นิยามผลิตภัณฑ์** ว่าโปรเจกต์นี้ทำอะไร / ไม่ทำอะไร / ทำงานอย่างไร  
ยังไม่ใช่แผน implement รายไฟล์

| รายการ | ค่า |
|--------|-----|
| ชื่อผลิตภัณฑ์ | eWeLink Monitor |
| รูปแบบ | Chrome extension (ระยะแรก) |
| ผู้ใช้หลัก | เจ้าของบ้าน / ผู้ดูแลวงจรไฟฟ้า ที่ใช้ SONOFF (POWCT และสวิตช์) ร่วมกับบัญชี eWeLink |
| พื้นที่อัตรา | การไฟฟ้านครหลวง (กฟน.) |
| สถานะเอกสาร | **v1.1.0 — implemented รอ ship**: cloud / LAN / ออโต + LAN agent ทางเลือก ([ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent)); CWS ยัง **1.0.x** |
| เวอร์ชัน | 1.1.0 (โค้ดใน repo) · Store 1.0.x |

---

## 1. ปัญหาที่แก้

พนักงานจดมิเตอร์มาเวลาไม่แน่นอน ทำให้ประมาณการใช้ไฟต่อรอบยาก  
มีหลายวงจรวัดด้วย [SONOFF POWCT](https://sonoff.tech/products/sonoff-pow-ring-smart-power-meter-powct) แต่ต้องการ **ยอดรวมเป็นบิลเดียว** และอยากเทียบกับสูตรคำนวณบนเว็บ [กฟน. คำนวณค่าไฟฟ้า](https://www.mea.or.th/our-services/mea-service/e-service/electric-monthly-calculate)

นอกจากนี้ต้องการ **เฝ้าดูและควบคุมอุปกรณ์ eWeLink ในที่เดียว** (สวิตช์ / มิเตอร์) โดยไม่ต้องสลับไปแอปตลอด มีทางไล่ดูทราฟฟิก WebSocket เมื่อดีบัก และเมื่อ **ไม่อยากใช้ cloud หรือเน็ตล่มแต่ยังอยู่ Wi‑Fi บ้าน** ต้องสั่ง/ดูมิเตอร์ผ่าน **LAN** ได้

## 2. คุณค่าที่ส่งมอบ

1. **มอนิเตอร์อุปกรณ์** — สถานะเรียลไทม์ผ่าน cloud WebSocket หรือ LAN (เลือกได้), ควบคุมสวิตช์, ดูค่ามิเตอร์ใน popup  
2. **ประมาณการค่าไฟฟ้า** ตามรอบเวลาที่กำหนดเอง จากหน่วยจริงของมิเตอร์ แล้วแตกยอดตามประเภทมิเตอร์ กฟน. (ไม่รวม TOU) พร้อมดูย้อนหลังและออก PDF — **ยังใช้ cloud เท่านั้น**  
3. **ประวัติการใช้ไฟ** — ดูหน่วยรายวัน/รายชั่วโมง กราฟ และแผนที่ความร้อน; นำเข้าไฟล์ประวัติจาก eWeLink ได้  
4. **เลือกแหล่งขนส่ง** — ออโต / cloud / LAN จาก popup และ Options; LAN agent บนเครื่องเป็นทางเลือก ([ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent))  

**ไม่ใช่** ใบแจ้งหนี้ทางการของ กฟน. และ **ยังไม่รวม** ส่วนลดตามนโยบายรัฐ (ตามหมายเหตุบนเว็บ กฟน.)

## 3. ผู้ใช้ทำอะไรได้บ้าง (Capabilities)

1. เชื่อมบัญชี eWeLink และ**ติ๊กเลือกอุปกรณ์**จากรายการในบัญชีที่จะนำมารวมในบิล (หลายเครื่องรวมเป็นยอดเดียว; ไม่กรองเฉพาะ POWCT — อุปกรณ์ที่ไม่มีมิเตอร์จะ error ตอนคำนวณ)
2. ตั้งประเภทมิเตอร์ กฟน. (ทุกประเภท non-TOU) และเห็น **ค่า Ft ของประเภทที่เลือก** ทันที
3. ตั้งรอบบิลด้วย template แล้วแก้วันเวลาเป็นรายรอบได้
4. เมื่อถึงเวลาสิ้นรอบ (หรือเปิดเครื่องทีหลัง) ระบบดึงหน่วย → รวม → คำนวณ → บันทึกผล
5. เปิดดูรอบก่อนหลัง และ Export PDF จากรอบนั้นได้ (พิมพ์/บันทึกเป็น PDF ผ่านเบราว์เซอร์)
6. ดูสถานะอุปกรณ์แบบมอนิเตอร์ใน popup (**อุปกรณ์ | บิล | Monitor**) และเห็น **สรุปรอบบิลปัจจุบัน** + ทางลัดไปประวัติ/PDF; ตั้งค่าบิลเต็มอยู่ใน Options
7. ควบคุมสวิตช์ (รวมหลายช่อง) และดูค่ามิเตอร์สดจากแดชบอร์ด — cloud: อัปเดตจาก WS ใช้ `d_seq` กันซ้ำ (**ค่าเดิมไม่รีเฟรชการ์ด**); LAN: จาก snapshot agent
8. เปิดแท็บ **Monitor** ใน popup เพื่อดูทราฟฟิกดิบ (เข้า/ออก) สำหรับดีบัก — โหมด cloud/ออโต: eWeLink WS + ไฮไลต์ `d_seq` ซ้ำ; โหมด LAN: snapshot + คำสั่งสวิตช์บน agent WS (HTTP `/v1/command` เป็น fallback)
9. ใน Options แท็บพลังงาน: ดึงประวัติหน่วยรายชั่วโมง/รายวัน → ตาราง สถิติ กราฟ (เส้น/แท่ง/พาย) และแผนที่ความร้อน; นำเข้าไฟล์ export จาก eWeLink ได้
10. ดูสรุปสิ่งที่มีในแต่ละรุ่นที่แท็บ **เกี่ยวกับ**
11. เลือกโหมด **ออโต / cloud / LAN** จาก popup และ Options → **LAN**; รัน [ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent) ถ้าจะใช้ LAN (token ร่วมกับ agent)
12. ใช้รายการอุปกรณ์จากแคชเมื่อโหมด LAN / ออโตออฟไลน์ — **ครั้งแรกต้องเคยซิงค์ cloud หรือวาง devicekey มือ**

## 4. มติผลิตภัณฑ์ที่ล็อกแล้ว

| หัวข้อ | มติ |
|--------|-----|
| หลายอุปกรณ์ | ผู้ใช้ติ๊กเลือกจากรายการในบัญชี → รวม kWh ที่เลือก = **บิลเดียว** |
| ประเภทมิเตอร์ | รองรับประเภท กฟน. **ยกเว้น TOU/TOD** — `1.1`, `1.2`, `2.1.1`, `2.1.2`, `3.1.1`–`3.1.3`, `5.1.1`–`5.1.3`, `6.1.1`–`6.1.3`, `7.1`, `8` (แยกตามแรงดันไฟฟ้าตามหมายเลข กฟน.) |
| รอบบิล | Template เริ่มต้น: วัน **19** เวลา **15:40** → วัน **19** เดือนถัดไป เวลา **15:30** (Asia/Bangkok) และ **แก้ได้รายรอบ** |
| ประวัติรอบ | ดูรอบก่อนหน้าได้ + **ออก PDF จากรอบนั้นได้** |
| ค่า Ft | พยายามดึงจาก กฟน. อัตโนมัติเป็นหลัก; ถ้าพังให้วาง/แก้มือได้ จนดึงอัตโนมัติกลับมาใช้ได้; แสดงตามประเภทที่เลือก + เดือนที่อ้างอิง |
| Runtime ระยะแรก | Chrome extension — ถ้าเครื่องปิด/เน็ตหลุด บิลจะ **ทำต่อเมื่อพร้อม**; สถานะ/สวิตช์บน LAN ใช้ได้ถ้า agent + แคชพร้อม |
| Runtime ระยะถัดไป | เผื่อต่อเป็นบริการค้างเครื่องได้ โดยไม่เปลี่ยนกติคาบิล |
| TOU / On–Off Peak | **นอกขอบเขต** |
| โหมดขนส่ง (1.1.0) | **ออโต / cloud / LAN** — Options + popup ค่าเดียวกัน; ค่าเริ่มต้น **ออโต**; cloud = พฤติกรรม 1.0.x |
| LAN agent | **ทางเลือก** — repo แยก [ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent); พอร์ต `18721` + shared token; bind `127.0.0.1` หรือ `EWELINK_LAN_BIND` (เช่น Pi); extension ใส่ `agentHost` ได้ (RFC1918 / `*.local`); **ไม่** login eWeLink; **ไม่** vendor ใน repo นี้ |
| สวิตช์ / มิเตอร์ LAN | โหมด `auto`/`lan` เมื่อ snapshot สด (WS จาก agent, ฟอล์แบค poll); โหมด `lan` **ไม่**ฟอล์แบค cloud ถ้า agent ล่ม |
| บิล / ประวัติชั่วโมง | **cloud เท่านั้น** (`getHoursKwh`) — ไม่ดึงผ่าน LAN |
| devicekey | เก็บในเครื่อง (แคช + manualKeys + agent) เพื่อถอดรหัส LAN — **ไม่ส่งไปเซิร์ฟเวอร์ของเรา** (ไม่มี) |
| WS Monitor | แสดงเฟรมใน popup; **ไม่** persist หลังปิด popup; **ไม่** จับ one-shot WS ของ billing; โหมด cloud/ออโต: shared eWeLink WS + ไฮไลต์ inbound `d_seq` ซ้ำ; โหมด LAN: agent WS snapshot + คำสั่งสวิตช์ (HTTP `/v1/command` fallback เป็น OUT) |
| `d_seq` (สถานะอุปกรณ์) | บนแท็บ **อุปกรณ์** โหมด cloud: ถ้า top-level `d_seq` เท่ากับครั้งก่อนของ device → **ไม่อัปเดต** cache/การ์ด; เฟรมไม่มี `d_seq` ยังอัปเดตได้ตามปกติ |

## 5. รอบบิลทำงานอย่างไร

### 5.1 Template เริ่มต้น

ตัวอย่างรอบติดกัน:

- รอบที่ 1: `19 ม.ค. 15:40` → `19 ก.พ. 15:30`
- รอบที่ 2: `19 ก.พ. 15:40` → `19 มี.ค. 15:30`
- รอบที่ 3: `19 มี.ค. 15:40` → `19 เม.ย. 15:30`

ช่องว่างประมาณ 10 นาที (15:30 → 15:40) เป็นจุดตัดรอบโดยเจตนา

### 5.2 กติกาช่วงเวลา

ใช้ช่วงแบบ half-open: **`[startAt, endAt)`**  
หน่วยตรง `endAt` ไปนับรอบถัดไป ไม่นับซ้ำสองรอบ

**ข้อมูลหน่วยสำหรับปิดรอบบิล:** ใช้ `getHoursKwh` รายชั่วโมง (~31 วันล่าสุดจากอุปกรณ์) ผสานกับไฟล์ import จาก eWeLink ถ้ามี — ช่วงที่อยู่นอกหน้าต่างสดจะ `incomplete` / แนะนำอัปโหลด export

**หน้าประวัติพลังงาน (Options):** ใช้เส้นทางเดียวกัน (`getHoursKwh` + import) สำหรับช่วงที่เลือก — แสดงตาราง กราฟ และแผนที่ความร้อน

`hundredDaysKwhData` (ยอดรายวัน ~100 วัน) ยังมีในโปรโตคอลอุปกรณ์ แต่ **ถึง 1.1.0 ก็ยังไม่ใช้เป็นแหล่งปิดรอบ**

### 5.3 แก้รายรอบ

ถ้าทราบว่าพนักงานจะมาวัน/เวลาอื่น ผู้ใช้แก้ `startAt` / `endAt` ของรอบนั้นได้ก่อนปิดรอบ โดยไม่บังคับให้ทุกเดือนเป็นวันที่ 19

### 5.4 Interval และ catch-up

1. เมื่อถึง `endAt` หรือเปิด extension แล้วพบรอบที่ยังไม่เสร็จ → เริ่มงานคำนวณ
2. ดึงประวัติหน่วยของทุกมิเตอร์ในช่วงรอบ
3. รวมหน่วย → คำนวณตามประเภทที่เลือก → **บันทึกรายงานถาวร**
4. ถ้าเครื่องปิด / ไม่มีเน็ต / API ล้มเหลว → สถานะ `pending` หรือ `failed` แล้ว **retry เมื่อพร้อม** ไม่ทิ้งรอบ

## 6. การคำนวณค่าไฟ (กฟน. แบบไม่ใช่ TOU)

อ้างอิงโครงสร้างหน้าคำนวณของ กฟน.

```text
ค่าไฟฟ้าฐาน = ค่าพลังงาน (ตามขั้น/อัตรา) + ค่าบริการ [+ ค่าความต้องการพลังงาน ถ้ามี]
ค่า Ft      = หน่วยรวม × อัตรา Ft ของประเภทที่เลือก
VAT 7%      = (ค่าฐาน + Ft) × 0.07
รวม         = ค่าฐาน + Ft + VAT
```

รายละเอียดเพิ่มเติม:

- ตารางอัตราพลังงานฐานเก็บใน repo (`src/billing/calculator.ts`); **ไม่ scrape** หน้าคำนวณ กฟน. สำหรับอัตราฐาน
- **เลขทศนิยม:** ใช้ **[decimal.js](https://github.com/MikeMcl/decimal.js)** ผ่าน `src/billing/money.ts` (`roundBaht`, `roundKwh`, `sumBaht`, `sumKwh`) — ปัดเงิน 2 ทศนิยม, หน่วย 4 ทศนิยม, `ROUND_HALF_UP`
- **ค่า Ft** ดึงจาก AJAX endpoint ของ กฟน. (`ft-month-select`) อัตโนมัติเป็นหลัก — ถ้าพังให้วาง/แก้มือใน Options; แคชใน `chrome.storage.local` + รีเฟรชรายวัน (alarm) และก่อนคำนวณรอบ
- **โหมดเดือน Ft:** `cycle-end` (ค่าเริ่มต้น) = เดือนปฏิทินของ `endAt` (Asia/Bangkok) เช่น รอบ 19 พ.ค.→19 มิ.ย. ใช้ Ft เดือน **06/2026**; หรือ `fixed` = ล็อกตาม `ftMonthKey` ใน Options
- เมื่อเลือกประเภทมิเตอร์ UI ต้องแสดง **Ft ของประเภทนั้น** + เดือนที่จะใช้ ให้เห็นชัด
- ประเภทที่ต้องใช้ Demand (kW): ใส่ค่าสูงสุดของรอบได้จากข้อมูล POWCT (ถ้ามี) หรือแก้เองก่อนออก PDF และต้องระบุในรายงานว่าเป็นค่าประมาณ

## 7. ประวัติรอบและการออก PDF

### 7.1 ประวัติ

- รายการรอบพร้อมสถานะ: `pending` / `completed` / `failed`
- เปิดรอบ `completed` ดูได้: ช่วงเวลา, หน่วยต่อเครื่อง, รวม, ประเภทมิเตอร์, Ft ที่ใช้, แตกยอดเต็ม
- PDF จากรอบเก่าใช้ **snapshot ที่บันทึกไว้** ไม่ต้องดึงข้อมูลอุปกรณ์ใหม่  
  (การคำนวณใหม่ถูกจำกัดด้วยหน้าต่าง `getHoursKwh` ~31 วันต่ออุปกรณ์ + ข้อมูลที่นำเข้าไว้)

### 7.2 เนื้อหา PDF (รอบปัจจุบันและรอบย้อนหลัง)

เปิดหน้าพิมพ์เฉพาะ (`src/pages/billing/print.tsx`) แล้วใช้ `window.print()` — ผู้ใช้เลือก "Save as PDF" ในเบราว์เซอร์ได้

- ช่วงเริ่ม–สิ้นสุด (เวลาไทย)
- รายการอุปกรณ์ + หน่วยต่อเครื่อง + ผลรวม
- ประเภทมิเตอร์ (รหัส + ชื่อ)
- อัตรา Ft ของประเภทที่เลือก + เดือน Ft + ยอดค่า Ft + แหล่งที่มา (`auto` / `manual` / `seed`)
- แตกยอด: พลังงานรายขั้น, ค่าบริการ, Demand (ถ้ามี), VAT, รวม
- Disclaimer: ประมาณการ / ไม่ใช่ใบแจ้งหนี้ กฟน. / ยังไม่รวมส่วนลดนโยบายรัฐ / ช่วงที่ข้อมูลไม่ครบ (incomplete) ถ้ามี

## 8. การไหลของระบบ (ภาพรวม)

```text
บัญชี eWeLink (cloud)
    ├─ WebSocket เรียลไทม์ → แดชบอร์ด / แท็บ Monitor          (โหมด cloud / ออโต)
    ├─ getHoursKwh (+ import) → บิล กฟน. / ประวัติพลังงาน      (cloud เท่านั้น)
    └─ แคชรายการ + devicekey → ใช้ตอน LAN / ออฟไลน์

ewelink-lan-agent (ทางเลือก, :18721 บนเครื่องนี้หรือ Pi ในบ้าน) — https://github.com/plugpogpag/ewelink-lan-agent
    ├─ WS /v1/ws snapshot + คำสั่งสวิตช์ → แดชบอร์ด / Monitor   (โหมด LAN)
    └─ mDNS + HTTP POST /v1/command → fallback / curl          (โหมด LAN / ออโตเมื่อสด)
```

งานพื้นหลังอยู่ใน Chrome service worker (`alarms` + catch-up เมื่อเปิดเครื่อง)  
เก็บ profile / รอบ / รายงาน / แคช Ft / ตั้งค่า LAN ใน `chrome.storage.local`  
PDF ผ่านหน้าพิมพ์เฉพาะ (`window.print()`) — ไม่ใช้ PDF library ภายนอก

## 9. สิ่งที่อยู่นอกขอบเขต (ตอนนี้)

- อัตรา TOU และการแยก On Peak / Off Peak
- ส่วนลดตามนโยบายรัฐ / เทียบยอดกับใบแจ้งหนี้จริงทีละบรรทัดอัตโนมัติ
- เซิร์ฟเวอร์ค้างเครื่อง / VPS (เก็บเป็นระยะถัดไป)
- การสั่งเปิด–ปิดโหลดผ่าน dry contact ของ POWCT
- การรับประกันว่าตัวเลขตรงกับใบ กฟน. 100% ในทุกกรณี Demand 15 นาที
- Persist / export ไฟล์จากแท็บ WS Monitor; จับ one-shot billing WebSocket ใน Monitor
- โคลน SonoffLAN เต็ม (RF / TH climate / DIY-only / หลายบ้าน)
- บิลหรือประวัติชั่วโมงผ่าน LAN

## 10. ความเสี่ยงที่ผู้ใช้ต้องรู้

| ความเสี่ยง | ผลต่อผลิตภัณฑ์ |
|------------|----------------|
| ประวัติชั่วโมงจากอุปกรณ์ ~31 วัน (`getHoursKwh`) | รอบ/ช่วงเก่ากว่านี้ต้องพึ่งไฟล์ import หรือ PDF snapshot เก่า |
| Rate limit ของ eWeLink API | ดึงหลายเครื่องเว้นจังหวะ ~400ms ต่อเครื่อง อาจช้าหรือต้อง retry |
| Demand จริงของ กฟน. เป็นช่วง 15 นาที | ค่าจาก POWCT อาจเป็นค่าประมาณ ต้องเขียนใน PDF |
| Extension รันเมื่อมี Chrome | ถ้าเครื่องปิดนาน งานบิลจะรอจนเปิดและมีเน็ต |
| แท็บ Monitor ไม่เก็บ log | ปิด popup แล้วรายการเฟรมหาย |
| โหมด LAN ต้องเปิด agent + token ตรงกัน | agent ล่มแล้วโหมด `lan` ไม่ฟอล์แบค cloud — โชว์ error |
| แคชรายการ/คีย์หลังซิงค์ cloud | เครื่องใหม่ / ยังไม่เคย Login cloud → ต้องวาง devicekey มือหรือออนไลน์ครั้งแรก |
| Chrome Web Store ยัง 1.0.x | ผู้ใช้ Store ยังไม่มี LAN จนกว่าจะ publish 1.1.0 |

## 11. ความสำเร็จของผลิตภัณฑ์ (Definition of Done — v1.0.0)

ถือว่าผลิตภัณฑ์ครบโจทย์เมื่อผู้ใช้สามารถ:

1. Login แล้วดู/ควบคุมอุปกรณ์แบบเรียลไทม์ใน popup
2. เลือกอุปกรณ์หลายเครื่องแล้วได้หน่วยรวมในช่วงรอบที่กำหนด
3. เลือกประเภทมิเตอร์ (non-TOU) แล้วเห็นค่า Ft ของประเภทนั้น
4. ได้ยอดประมาณการแตกตามสูตร กฟน. (ฐาน + Ft + VAT [+ Demand ถ้ามี])
5. ตั้ง/แก้รอบบิลแบบ template + รายรอบได้
6. ระบบทำต่อได้หลังเครื่องปิดหรือเน็ตหลุด
7. ดูรอบย้อนหลังและออก PDF จากรอบนั้นได้
8. ดูประวัติพลังงานและแท็บเกี่ยวกับรุ่นปัจจุบันได้
9. เปิดแท็บ Monitor แล้วเห็นเฟรม WebSocket ของ session ปัจจุบัน (รวมแถวที่ไฮไลต์เมื่อ `d_seq` ซ้ำ)

## 11.1 ความสำเร็จของผลิตภัณฑ์ (Definition of Done — v1.1.0)

โค้ดใน repo ครบโจทย์ 1.1.0 เมื่อผู้ใช้ (Load unpacked) สามารถ:

1. เลือกโหมด **ออโต / cloud / LAN** จาก popup และ Options ค่าเดียวกัน
2. โหมด **cloud** — แดชบอร์ด/สวิตช์/Monitor เหมือน 1.0.x โดยไม่ต้องรัน agent
3. โหมด **LAN** — ดูมิเตอร์และสั่งสวิตช์บน Wi‑Fi บ้านเมื่อ agent เปิด; agent ปิดแล้วไม่ดึง cloud เงียบ ๆ; แท็บ Monitor แสดง snapshot + คำสั่งบน agent WS
4. โหมด **ออโต** — ใช้ LAN เมื่อ snapshot สด ไม่ถึงแล้วใช้ cloud
5. ใช้แคชรายการอุปกรณ์เมื่อออฟไลน์ (หลังเคยซิงค์ cloud หรือวางคีย์มือ)
6. บิลและประวัติชั่วโมงยังทำงานผ่าน cloud
7. แท็บเกี่ยวกับมี notes รุ่น 1.1.0

**ยังไม่** นับว่า ship จนกว่าจะ QA บน Wi‑Fi บ้าน + publish Store

## 12. อ้างอิง

- อุปกรณ์: [SONOFF POW Ring Smart Power Meter (POWCT)](https://sonoff.tech/products/sonoff-pow-ring-smart-power-meter-powct)
- สูตร / UI อ้างอิง: [กฟน. คำนวณค่าไฟฟ้า](https://www.mea.or.th/our-services/mea-service/e-service/electric-monthly-calculate)
- Developer API: [eWeLink Developer Center](https://dev.ewelink.cc/)
- ธีม UI ปัจจุบัน: ดู `design.md` และ `design-system/ewelink-monitor/MASTER.md`
- WS Monitor: [`docs/superpowers/specs/2026-08-06-ws-traffic-monitor-design.md`](docs/superpowers/specs/2026-08-06-ws-traffic-monitor-design.md)
- แท็บเกี่ยวกับ: [`docs/superpowers/specs/2026-08-05-options-about-tab-design.md`](docs/superpowers/specs/2026-08-05-options-about-tab-design.md)
- LAN (1.1.0): [`docs/superpowers/specs/2026-08-13-v1.1.0-powct-lan-design.md`](docs/superpowers/specs/2026-08-13-v1.1.0-powct-lan-design.md) · [ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent)

## 13. สถานะการ ship (v1.0.0)

รวมงานจาก billing Phase 1–6 (ดูแผนเดิมด้านล่าง) + แดชบอร์ดเรียลไทม์ + Monitor + ประวัติพลังงาน

| ส่วน | เนื้อหา | สถานะ |
|------|---------|--------|
| Billing Phase 1–6 | รอบบิล, calculator non-TOU, Ft, catch-up, ประวัติ, PDF | ✅ ใน 1.0.0 |
| Popup dashboard | อุปกรณ์เรียลไทม์, สวิตช์/มิเตอร์, สรุปบิล; ข้ามอัปเดตการ์ดเมื่อ `d_seq` ซ้ำ | ✅ |
| WS Monitor | แท็บ Monitor ใน popup; ไฮไลต์ inbound `d_seq` ซ้ำ (ไม่กรองทิ้ง) | ✅ |
| Chrome Web Store | Publish แล้ว — ID `djagojeiaclpncaokbconnjadlgcjmhm` (คนละค่ากับทีม zip) | ✅ |
| พลังงาน | `getHoursKwh` + กราฟ/heatmap + import | ✅ |
| เกี่ยวกับ | Highlights รุ่น 1.0.0 ใน Options | ✅ |

### 13.1 v1.1.0 (implemented รอ publish)

| ส่วน | เนื้อหา | สถานะ |
|------|---------|--------|
| โหมดขนส่ง | ออโต / cloud / LAN — popup + Options | ✅ ในโค้ด |
| LAN agent | Python agent `:18721` + token; remote `agentHost` ได้ | ✅ [ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent) (ไม่ vendor ที่นี่) |
| มิเตอร์ / สวิตช์ LAN | snapshot + `lanCommand`; ข้าม cloud WS ในโหมด LAN | ✅ ในโค้ด |
| LAN Monitor | แท็บ Monitor ในโหมด LAN: agent WS snapshot + คำสั่งสวิตช์บน socket เดียวกัน | ✅ ในโค้ด |
| แคชออฟไลน์ | รายการ + devicekey หลังซิงค์ cloud | ✅ ในโค้ด |
| บิล / ประวัติชั่วโมง | ไม่เปลี่ยน — cloud | ✅ |
| เกี่ยวกับ | notes 1.1.0 | ✅ ในโค้ด |
| Chrome Web Store | ยัง **1.0.x** | ⏳ รอ QA + publish |

แผน LAN: [`docs/superpowers/plans/2026-08-13-v1.1.0-powct-lan.md`](docs/superpowers/plans/2026-08-13-v1.1.0-powct-lan.md)  
แผน implement บิลเดิม: [`docs/superpowers/plans/2026-07-27-mea-billing-implementation.md`](docs/superpowers/plans/2026-07-27-mea-billing-implementation.md)

| Phase | เนื้อหา | สถานะ |
|-------|---------|--------|
| 0 | grill + ponytail gate | ✅ |
| 1 | Domain: cycle, calculator (non-TOU), Ft resolve | ✅ |
| 2 | Storage + Options UI (เลือกอุปกรณ์/ประเภท/Ft/รอบ) + popup สรุป | ✅ |
| 3 | ดึง `getHoursKwh` + aggregate หลายเครื่อง + merge import | ✅ |
| 4 | Service worker: alarm ปิดรอบ + catch-up + Ft refresh รายวัน | ✅ |
| 5 | ประวัติรอบ + Export PDF (print) | ✅ |
| 6 | ขยายประเภทมิเตอร์ non-TOU ที่เหลือ (รวม Demand) | ✅ |

**โมดูลหลัก**

| โมดูล | บทบาท |
|--------|--------|
| `src/billing/cycle.ts` | สร้าง/ต่อรอบ half-open, โซน Asia/Bangkok |
| `src/billing/money.ts` | **decimal.js** — `roundBaht`, `roundKwh`, `satangToBaht`, sum helpers |
| `src/billing/moneyFormat.ts` | UI formatters (`formatBaht`, `formatKwh`, `formatFtRate`) — ไม่ดึง decimal.js |
| `src/billing/calculator.ts` | คำนวณค่าไฟ non-TOU (ใช้ money.ts) |
| `src/billing/ft.ts`, `fetchMeaFt.ts`, `ensureFt.ts` | แคช Ft, ดึงจาก กฟน., fallback มือ |
| `src/billing/aggregate.ts`, `hoursKwhRows.ts`, `mergeHourlyEnergy.ts` | รวม kWh หลายเครื่องในช่วงรอบจากชั่วโมง + import |
| `src/billing/catchup.ts`, `runBilling.ts` | ปิดรอบอัตโนมัติ + retry |
| `src/billing/store.ts` | profile / cycles / reports ใน storage |
| `src/pages/billing/*` | UI ตั้งค่า, ประวัติพลังงาน, ประวัติรอบ, popup สรุป, หน้าพิมพ์ PDF |
| `src/utils/ewelinkRealtime.ts`, `ewelinkWsTraffic.ts` | WS เรียลไทม์ร่วม + ring buffer / `findDuplicateDSeqEntryIds` สำหรับ Monitor |
| `src/utils/deviceStatusCache.ts`, `ewelinkRealtimeParse.ts` | Seed/patch สถานะ; อ่าน `d_seq` และข้ามอัปเดตซ้ำบนแท็บอุปกรณ์ |
| `src/pages/options/releaseNotes.ts`, `AboutPanel.tsx` | สรุปรุ่นในแท็บเกี่ยวกับ |
| `src/utils/lanTransport.ts`, `useLanTransport.ts` | โหมด / แคช / client ไป agent |
| `src/pages/options/LanPanel.tsx` | แท็บ Options → LAN |
| [ewelink-lan-agent](https://github.com/plugpogpag/ewelink-lan-agent) | mDNS + AES + HTTP localhost (repo แยก) |

**ทดสอบ:** Vitest สำหรับ domain และ component tests บางส่วน (`npm test`)  
**คุณภาพก่อนปิดงาน:** lint → build → test → review squad (ดู `AGENTS.md`)

## 14. ขั้นถัดไป (หลัง v1.1.0 ในโค้ด)

1. **Manual QA บน Wi‑Fi บ้าน** — cloud โดยไม่เปิด agent; ออโต + agent (POWCT แท็ก LAN, W/V/A, สวิตช์); โหมด LAN + airplane (Wi‑Fi เปิด); ปิด agent แล้วโหมด LAN ต้อง error ไม่ดึง cloud; แท็บบิลยังต้องมีเน็ต
2. **Publish 1.1.0** — Chrome Web Store + อัปเดต listing / privacy ที่ Store (เอกสารใน repo อัปเดตแล้ว)
3. **เทียบยอด** — ตรวจค่าประมาณการกับหน้าคำนวณ กฟน. สำหรับประเภทที่ใช้บ่อย
4. **Polish** — ข้อความ error, loading, รอบ `failed` / อุปกรณ์ไม่รองรับมิเตอร์
5. **ระยะถัดไป (นอก 1.1.0):** always-on server, TOU, ส่วนลดนโยบายรัฐ, Monitor เก็บ/export — ตาม §9
